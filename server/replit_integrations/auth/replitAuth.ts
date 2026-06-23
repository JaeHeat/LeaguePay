import session from "express-session";
import type { Express, RequestHandler } from "express";
import connectPg from "connect-pg-simple";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import rateLimit from "express-rate-limit";
import { authStorage, sanitizeUser } from "./storage";
import { sendPasswordResetEmail, sendVerificationEmail } from "../../email";
import { generateTotpSecret, verifyTotp, totpAuthUrl, generateRecoveryCodes, hashRecoveryCode } from "../../totp";
import { normalizeUsState } from "../../geo";

// Issue (or re-issue) an email-verification token and send the email. Token is stored hashed; the
// raw token goes in the link. Best-effort: a send failure logs the link but doesn't break signup.
async function issueEmailVerification(userId: string, email: string, req: any): Promise<void> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const hashed = crypto.createHash("sha256").update(rawToken).digest("hex");
  const expiry = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await authStorage.setEmailVerificationToken(userId, hashed, expiry);
  const protocol = req.headers["x-forwarded-proto"] || req.protocol || "https";
  const host = req.headers["x-forwarded-host"] || req.get("host");
  const verifyUrl = `${protocol}://${host}/api/auth/verify-email?token=${rawToken}`;
  const sent = await sendVerificationEmail(email, verifyUrl);
  if (!sent) console.log(`[Verify] email send failed; verification link for ${email}: ${verifyUrl}`);
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { message: "Too many attempts. Please try again in 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

const strictLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: { message: "Too many password reset attempts. Please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});

declare module "express-session" {
  interface SessionData {
    userId?: string;
  }
}

export function getSession() {
  const sessionTtl = 7 * 24 * 60 * 60 * 1000;
  const pgStore = connectPg(session);
  const sessionStore = new pgStore({
    conString: process.env.DATABASE_URL,
    createTableIfMissing: false,
    ttl: sessionTtl,
    tableName: "sessions",
  });
  return session({
    secret: process.env.SESSION_SECRET!,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: sessionTtl,
    },
  });
}

export async function setupAuth(app: Express) {
  app.set("trust proxy", 1);
  app.use(getSession());

  app.post("/api/auth/register", authLimiter, async (req, res) => {
    try {
      const { email, password, firstName, lastName, state } = req.body;

      if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required" });
      }

      if (password.length < 8) {
        return res.status(400).json({ message: "Password must be at least 8 characters" });
      }

      // State is required for legal eligibility (some states restrict paid fantasy). Validate it.
      const normalizedState = normalizeUsState(state);
      if (!normalizedState) {
        return res.status(400).json({ message: "Please select your US state." });
      }

      const existingUser = await authStorage.getUserByEmail(email.toLowerCase().trim());
      if (existingUser) {
        return res.status(409).json({ message: "An account with this email already exists" });
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const user = await authStorage.createUser({
        email: email.toLowerCase().trim(),
        passwordHash,
        firstName: firstName || null,
        lastName: lastName || null,
        state: normalizedState,
      });

      // Send the verification email (non-blocking — the user is logged in immediately but stays
      // unverified until they confirm; sensitive money-out actions are gated on verification).
      issueEmailVerification(user.id, user.email!, req).catch((e) => console.error("issueEmailVerification:", e));

      // Regenerate the session id on auth to prevent session fixation (a pre-login cookie
      // an attacker planted must not carry over into the authenticated session).
      req.session.regenerate((regenErr) => {
        if (regenErr) {
          console.error("Session regenerate error:", regenErr);
          return res.status(500).json({ message: "Failed to create session" });
        }
        req.session.userId = user.id;
        req.session.save((err) => {
          if (err) {
            console.error("Session save error:", err);
            return res.status(500).json({ message: "Failed to create session" });
          }
          const safeUser = sanitizeUser(user);
          res.status(201).json(safeUser);
        });
      });
    } catch (error) {
      console.error("Registration error:", error);
      res.status(500).json({ message: "Failed to create account" });
    }
  });

  app.post("/api/auth/login", authLimiter, async (req, res) => {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required" });
      }

      const user = await authStorage.getUserByEmail(email.toLowerCase().trim());
      if (!user || !user.passwordHash) {
        return res.status(401).json({ message: "Invalid email or password" });
      }

      const isValid = await bcrypt.compare(password, user.passwordHash);
      if (!isValid) {
        return res.status(401).json({ message: "Invalid email or password" });
      }

      // Regenerate the session id on login to prevent session fixation.
      req.session.regenerate((regenErr) => {
        if (regenErr) {
          console.error("Session regenerate error:", regenErr);
          return res.status(500).json({ message: "Failed to create session" });
        }
        req.session.userId = user.id;
        req.session.save((err) => {
          if (err) {
            console.error("Session save error:", err);
            return res.status(500).json({ message: "Failed to create session" });
          }
          const safeUser = sanitizeUser(user);
          res.json(safeUser);
        });
      });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ message: "Failed to log in" });
    }
  });

  app.get("/api/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        console.error("Logout error:", err);
      }
      res.redirect("/");
    });
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        console.error("Logout error:", err);
        return res.status(500).json({ message: "Failed to log out" });
      }
      res.json({ message: "Logged out" });
    });
  });

  app.post("/api/auth/forgot-password", strictLimiter, async (req, res) => {
    try {
      const { email } = req.body;
      if (!email) {
        return res.status(400).json({ message: "Email is required" });
      }

      const user = await authStorage.getUserByEmail(email.toLowerCase().trim());
      if (user) {
        const rawToken = crypto.randomBytes(32).toString("hex");
        const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");
        const expiry = new Date(Date.now() + 60 * 60 * 1000);
        await authStorage.setResetToken(user.id, hashedToken, expiry);
        const protocol = req.headers["x-forwarded-proto"] || req.protocol || "https";
        const host = req.headers["x-forwarded-host"] || req.get("host");
        const resetUrl = `${protocol}://${host}/auth/reset-password?token=${rawToken}`;
        const emailSent = await sendPasswordResetEmail(email, resetUrl);
        if (!emailSent) {
          console.log(`[Password Reset] Email send failed, reset link for ${email}: ${resetUrl}`);
        }
      }

      res.json({ message: "If an account with that email exists, password reset instructions have been sent." });
    } catch (error) {
      console.error("Forgot password error:", error);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  });

  app.post("/api/auth/reset-password", strictLimiter, async (req, res) => {
    try {
      const { token, password } = req.body;
      if (!token || !password) {
        return res.status(400).json({ message: "Token and new password are required" });
      }

      if (password.length < 8) {
        return res.status(400).json({ message: "Password must be at least 8 characters" });
      }

      const hashedToken = crypto.createHash("sha256").update(token).digest("hex");
      const user = await authStorage.getUserByResetToken(hashedToken);
      if (!user || !user.resetTokenExpiry || new Date() > user.resetTokenExpiry) {
        return res.status(400).json({ message: "This reset link has expired or is invalid. Please request a new one." });
      }

      const passwordHash = await bcrypt.hash(password, 12);
      await authStorage.updatePassword(user.id, passwordHash);

      res.json({ message: "Your password has been reset successfully. You can now sign in." });
    } catch (error) {
      console.error("Reset password error:", error);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  });

  // Verify an email via the link in the verification email. Redirects to a friendly page.
  app.get("/api/auth/verify-email", async (req, res) => {
    try {
      const token = String(req.query.token || "");
      if (!token) return res.redirect("/?verified=invalid");
      const hashed = crypto.createHash("sha256").update(token).digest("hex");
      const user = await authStorage.getUserByVerificationToken(hashed);
      if (!user || !user.emailVerificationExpiry || new Date() > user.emailVerificationExpiry) {
        return res.redirect("/?verified=expired");
      }
      await authStorage.markEmailVerified(user.id);
      return res.redirect("/?verified=success");
    } catch (error) {
      console.error("Verify email error:", error);
      return res.redirect("/?verified=error");
    }
  });

  // Resend the verification email to the logged-in user.
  app.post("/api/auth/resend-verification", authLimiter, async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ message: "Unauthorized" });
      const user = await authStorage.getUser(req.session.userId);
      if (!user?.email) return res.status(400).json({ message: "No email on file" });
      if (user.emailVerified) return res.json({ message: "Your email is already verified." });
      await issueEmailVerification(user.id, user.email, req);
      res.json({ message: "Verification email sent. Check your inbox." });
    } catch (error) {
      console.error("Resend verification error:", error);
      res.status(500).json({ message: "Could not resend verification email." });
    }
  });

  // --- Two-factor authentication (TOTP) ---

  // Step 1: generate a secret (stored but not yet active) and return the otpauth URI + secret
  // for the user to add to their authenticator app.
  app.post("/api/auth/2fa/setup", async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ message: "Unauthorized" });
      const user = await authStorage.getUser(req.session.userId);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      if (user.totpEnabled) return res.status(400).json({ message: "Two-factor authentication is already enabled." });
      const secret = generateTotpSecret();
      await authStorage.setTotpSecret(user.id, secret);
      res.json({ secret, otpauthUrl: totpAuthUrl(secret, user.email || "account") });
    } catch (error) {
      console.error("2FA setup error:", error);
      res.status(500).json({ message: "Could not start 2FA setup." });
    }
  });

  // Step 2: confirm a code from the app to enable 2FA; returns one-time recovery codes (shown once).
  app.post("/api/auth/2fa/enable", authLimiter, async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ message: "Unauthorized" });
      const user = await authStorage.getUser(req.session.userId);
      if (!user?.totpSecret) return res.status(400).json({ message: "Start 2FA setup first." });
      if (user.totpEnabled) return res.status(400).json({ message: "Already enabled." });
      const { code } = req.body || {};
      if (!verifyTotp(user.totpSecret, String(code || ""), Math.floor(Date.now() / 1000))) {
        return res.status(400).json({ message: "That code didn't match. Make sure your phone's clock is correct and try again." });
      }
      const { plain, hashed } = generateRecoveryCodes();
      await authStorage.enableTotp(user.id, hashed);
      res.json({ message: "Two-factor authentication enabled.", recoveryCodes: plain });
    } catch (error) {
      console.error("2FA enable error:", error);
      res.status(500).json({ message: "Could not enable 2FA." });
    }
  });

  // Disable 2FA — requires a current code or a recovery code to prove possession.
  app.post("/api/auth/2fa/disable", authLimiter, async (req: any, res) => {
    try {
      if (!req.session?.userId) return res.status(401).json({ message: "Unauthorized" });
      const user = await authStorage.getUser(req.session.userId);
      if (!user?.totpEnabled || !user.totpSecret) return res.status(400).json({ message: "2FA is not enabled." });
      const { code } = req.body || {};
      const codeStr = String(code || "");
      const validTotp = verifyTotp(user.totpSecret, codeStr, Math.floor(Date.now() / 1000));
      const recovery = user.totpRecoveryCodes || [];
      const validRecovery = recovery.includes(hashRecoveryCode(codeStr));
      if (!validTotp && !validRecovery) {
        return res.status(400).json({ message: "Enter a valid authenticator or recovery code to disable 2FA." });
      }
      await authStorage.disableTotp(user.id);
      res.json({ message: "Two-factor authentication disabled." });
    } catch (error) {
      console.error("2FA disable error:", error);
      res.status(500).json({ message: "Could not disable 2FA." });
    }
  });
}

export const isAuthenticated: RequestHandler = async (req: any, res, next) => {
  if (!req.session.userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const user = await authStorage.getUser(req.session.userId);
  if (!user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  if (user.isSuspended) {
    return res.status(403).json({ message: "Account suspended" });
  }

  req.user = {
    id: user.id,
    claims: {
      sub: user.id,
      email: user.email,
      first_name: user.firstName,
      last_name: user.lastName,
      isAdmin: user.isAdmin,
    },
  };

  next();
};

export const isAdminUser: RequestHandler = async (req: any, res, next) => {
  if (!req.user?.claims?.isAdmin) {
    return res.status(403).json({ message: "Forbidden" });
  }
  next();
};

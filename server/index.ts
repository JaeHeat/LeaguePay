import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { runMigrations } from 'stripe-replit-sync';
import { getStripeSync } from "./stripeClient";
import { WebhookHandlers } from "./webhookHandlers";
import { storage } from "./storage";
import { startAutoPayoutScheduler } from "./auto-payouts";
import { startLiveScoreUpdater } from "./live-sports";
import { startDailyScheduler } from "./daily-scheduler";
import { ogMiddleware } from "./og-middleware";
import helmet from "helmet";
import compression from "compression";
import rateLimit from "express-rate-limit";
import { captureError, installProcessGuards } from "./observability";

installProcessGuards();

const app = express();

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

app.use(compression());

// Liveness probe — DB-independent, not rate-limited, fast. Used by Railway's healthcheck, Docker
// HEALTHCHECK, and the uptime sentinel to confirm the process is up before routing traffic to it.
app.get("/healthz", (_req, res) => {
  res.status(200).json({ status: "ok", uptime: process.uptime() });
});

// Global API rate limiter — 300 requests per minute per IP across all /api routes
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  message: { message: "Too many requests. Please slow down and try again." },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => !req.path.startsWith("/api"),
});
app.use(apiLimiter);
const httpServer = createServer(app);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

async function initStripe() {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    log("DATABASE_URL not set, skipping Stripe initialization", "stripe");
    return;
  }

  try {
    log("Initializing Stripe schema...", "stripe");
    await runMigrations({ 
      databaseUrl,
      schema: 'stripe'
    });
    log("Stripe schema ready", "stripe");

    const stripeSync = await getStripeSync();

    log("Setting up managed webhook...", "stripe");
    // Public base URL for the managed Stripe webhook — host-agnostic. Priority: explicit PUBLIC_URL
    // (e.g. https://leaguepay.com) > Railway's auto-provided domain > Replit domains. On any host
    // where one of these is set, the webhook endpoint self-registers with Stripe.
    const webhookBaseUrl =
      process.env.PUBLIC_URL ||
      (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "") ||
      (process.env.REPLIT_DOMAINS ? `https://${process.env.REPLIT_DOMAINS.split(",")[0]}` : "");
    if (webhookBaseUrl) {
      try {
        const result = await stripeSync.findOrCreateManagedWebhook(
          `${webhookBaseUrl}/api/stripe/webhook`
        );
        if (result?.webhook?.url) {
          log(`Webhook configured: ${result.webhook.url}`, "stripe");
        } else {
          log("Webhook setup completed", "stripe");
        }
      } catch (whErr: any) {
        log(`Webhook setup warning: ${whErr.message}`, "stripe");
      }
    }

    log("Syncing Stripe data in background...", "stripe");
    stripeSync.syncBackfill()
      .then(() => {
        log("Stripe data synced", "stripe");
      })
      .catch((err: any) => {
        log(`Error syncing Stripe data: ${err.message}`, "stripe");
      });
  } catch (error: any) {
    log(`Failed to initialize Stripe: ${error.message}`, "stripe");
  }
}

app.post(
  '/api/stripe/webhook',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    const signature = req.headers['stripe-signature'];

    if (!signature) {
      return res.status(400).json({ error: 'Missing stripe-signature' });
    }

    try {
      const sig = Array.isArray(signature) ? signature[0] : signature;

      if (!Buffer.isBuffer(req.body)) {
        log('Webhook body is not a Buffer', 'stripe');
        return res.status(500).json({ error: 'Webhook processing error' });
      }

      await WebhookHandlers.processWebhook(req.body as Buffer, sig);
      
      await WebhookHandlers.handleCheckoutSessionFromWebhook(req.body as Buffer, sig);

      res.status(200).json({ received: true });
    } catch (error: any) {
      log(`Webhook error: ${error.message}`, 'stripe');
      res.status(400).json({ error: 'Webhook processing error' });
    }
  }
);

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      // Do NOT log response bodies for auth/user/wallet endpoints — they contain PII
      // (emails, balances) and tokens. For other endpoints, log a truncated preview only.
      const isSensitive = /\/(auth|login|user|wallet|withdraw|stripe)/i.test(path);
      if (capturedJsonResponse && !isSensitive) {
        const preview = JSON.stringify(capturedJsonResponse);
        logLine += ` :: ${preview.length > 200 ? preview.slice(0, 200) + "…" : preview}`;
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  await initStripe();
  await registerRoutes(httpServer, app);

  app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    // Only surface a generic message to the client for 5xx — never leak internal error text.
    const message = status >= 500 ? "Internal Server Error" : (err.message || "Request failed");

    // Route every server error through the central sink (structured, redacted, Sentry-ready).
    captureError(err, {
      scope: "http",
      method: req.method,
      path: req.path,
      statusCode: status,
      userId: (req as any).user?.id,
    });

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });

  app.use(ogMiddleware);

  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
      // reusePort is not supported on Windows/macOS (throws ENOTSUP); enable only on Linux.
      ...(process.platform === "linux" ? { reusePort: true } : {}),
    },
    () => {
      log(`serving on port ${port}`);
      
      // Start automatic payout scheduler - checks every 30 minutes for completed seasons
      startAutoPayoutScheduler(30);
      log("Auto-payout scheduler started (checking every 30 minutes)");
      
      // Start live score updater for Super Bowl Squares - checks every 30 seconds during games
      startLiveScoreUpdater(30);
      log("Live score updater started (checking every 30 seconds)");
      
      // Start daily scheduler for playoff probability simulations - runs at 6 AM daily
      startDailyScheduler();
      log("Daily scheduler started (playoff probabilities at 6 AM)");
    },
  );
})();

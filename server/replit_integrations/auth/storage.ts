import { users, type User, type UpsertUser } from "@shared/models/auth";
import { db } from "../../db";
import { eq } from "drizzle-orm";

export interface IAuthStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserByResetToken(token: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  createUser(user: { email: string; passwordHash: string; firstName?: string | null; lastName?: string | null; state?: string | null }): Promise<User>;
  setResetToken(userId: string, token: string, expiry: Date): Promise<void>;
  updatePassword(userId: string, passwordHash: string): Promise<void>;
  clearResetToken(userId: string): Promise<void>;
}

class AuthStorage implements IAuthStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async createUser(userData: { email: string; passwordHash: string; firstName?: string | null; lastName?: string | null; state?: string | null }): Promise<User> {
    const [user] = await db
      .insert(users)
      .values({
        email: userData.email,
        passwordHash: userData.passwordHash,
        firstName: userData.firstName,
        lastName: userData.lastName,
        state: userData.state ?? null,
      })
      .returning();
    return user;
  }

  async getUserByResetToken(token: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.resetToken, token));
    return user;
  }

  async setResetToken(userId: string, token: string, expiry: Date): Promise<void> {
    await db.update(users).set({ resetToken: token, resetTokenExpiry: expiry }).where(eq(users.id, userId));
  }

  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    await db.update(users).set({ passwordHash, resetToken: null, resetTokenExpiry: null, updatedAt: new Date() }).where(eq(users.id, userId));
  }

  async clearResetToken(userId: string): Promise<void> {
    await db.update(users).set({ resetToken: null, resetTokenExpiry: null }).where(eq(users.id, userId));
  }

  // --- Email verification ---
  async setEmailVerificationToken(userId: string, token: string, expiry: Date): Promise<void> {
    await db.update(users).set({ emailVerificationToken: token, emailVerificationExpiry: expiry }).where(eq(users.id, userId));
  }

  async getUserByVerificationToken(token: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.emailVerificationToken, token));
    return user;
  }

  async markEmailVerified(userId: string): Promise<void> {
    await db.update(users)
      .set({ emailVerified: true, emailVerificationToken: null, emailVerificationExpiry: null, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  // --- TOTP / 2FA ---
  async setTotpSecret(userId: string, secret: string): Promise<void> {
    await db.update(users).set({ totpSecret: secret, updatedAt: new Date() }).where(eq(users.id, userId));
  }

  async enableTotp(userId: string, recoveryCodes: string[]): Promise<void> {
    await db.update(users).set({ totpEnabled: true, totpRecoveryCodes: recoveryCodes, updatedAt: new Date() }).where(eq(users.id, userId));
  }

  async disableTotp(userId: string): Promise<void> {
    await db.update(users).set({ totpEnabled: false, totpSecret: null, totpRecoveryCodes: null, updatedAt: new Date() }).where(eq(users.id, userId));
  }

  async consumeRecoveryCode(userId: string, remaining: string[]): Promise<void> {
    await db.update(users).set({ totpRecoveryCodes: remaining, updatedAt: new Date() }).where(eq(users.id, userId));
  }
}

export const authStorage = new AuthStorage();

// Strip every server-only / secret field before sending a user object to the client.
const SENSITIVE_USER_FIELDS = [
  "passwordHash", "password_hash", "resetToken", "resetTokenExpiry",
  "emailVerificationToken", "emailVerificationExpiry",
  "totpSecret", "totpRecoveryCodes",
] as const;

export function sanitizeUser<T extends Record<string, any>>(user: T): Omit<T, typeof SENSITIVE_USER_FIELDS[number]> {
  const clone: any = { ...user };
  for (const f of SENSITIVE_USER_FIELDS) delete clone[f];
  // Expose only whether 2FA is on, never the secret/codes.
  return clone;
}

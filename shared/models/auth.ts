import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)]
);

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  passwordHash: text("password_hash"),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  walletBalance: integer("wallet_balance").notNull().default(0),
  stripeConnectAccountId: varchar("stripe_connect_account_id"),
  stripeAccountCountry: varchar("stripe_account_country"),
  showOnLeaderboard: boolean("show_on_leaderboard").notNull().default(true),
  preferredCurrency: varchar("preferred_currency").notNull().default("USD"),
  country: varchar("country"),
  state: varchar("state"), // 2-letter US state for geo-gating restricted jurisdictions
  sleeperUsername: varchar("sleeper_username"),
  sleeperUserId: varchar("sleeper_user_id"),
  commissionerSince: timestamp("commissioner_since"),
  leaguesCommissioned: integer("leagues_commissioned").notNull().default(0),
  seasonsCommissioned: integer("seasons_commissioned").notNull().default(0),
  totalPayoutsProcessed: integer("total_payouts_processed").notNull().default(0),
  commissionerRating: integer("commissioner_rating"),
  commissionerReviewCount: integer("commissioner_review_count").notNull().default(0),
  isAdmin: boolean("is_admin").notNull().default(false),
  isSuspended: boolean("is_suspended").notNull().default(false),
  suspendedReason: text("suspended_reason"),
  notificationPreferences: jsonb("notification_preferences").notNull().default({ payments: true, bets: true, league: true, marketplace: true }).$type<{ payments: boolean; bets: boolean; league: boolean; marketplace: boolean }>(),
  resetToken: varchar("reset_token"),
  resetTokenExpiry: timestamp("reset_token_expiry"),
  emailVerified: boolean("email_verified").notNull().default(false),
  emailVerificationToken: varchar("email_verification_token"),
  emailVerificationExpiry: timestamp("email_verification_expiry"),
  totpSecret: varchar("totp_secret"),
  totpEnabled: boolean("totp_enabled").notNull().default(false),
  totpRecoveryCodes: jsonb("totp_recovery_codes").$type<string[]>(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

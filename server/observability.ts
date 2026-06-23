// Centralized error capture. Today it emits a single structured JSON line per error (greppable,
// ingestable by any log pipeline) and is the one place to wire a real sink. To send to Sentry,
// install @sentry/node, set SENTRY_DSN, and forward inside `captureError` — every call site already
// routes through here, so no other code changes are needed.

const SENTRY_DSN = process.env.SENTRY_DSN;

// Lazily-initialized Sentry client. Activates only when SENTRY_DSN is set AND @sentry/node is
// installed — so this file works with or without the dependency. `null` = not initialized yet,
// `false` = unavailable (don't retry), object = ready.
let sentry: any = null;
async function getSentry(): Promise<any> {
  if (!SENTRY_DSN) return false;
  if (sentry !== null) return sentry;
  try {
    // Dynamic import so the package is optional; install @sentry/node to enable.
    const Sentry = await import("@sentry/node" as any).then((m: any) => m.default || m);
    Sentry.init({ dsn: SENTRY_DSN, tracesSampleRate: 0, environment: process.env.NODE_ENV });
    sentry = Sentry;
    console.log("[observability] Sentry initialized");
  } catch {
    console.warn("[observability] SENTRY_DSN set but @sentry/node not installed — logging only. Run: npm i @sentry/node");
    sentry = false;
  }
  return sentry;
}

// Keys whose values must never reach logs/telemetry.
const REDACT_KEYS = /pass(word)?|token|secret|authorization|cookie|cardnumber|cvc|ssn|totp/i;

function redact(value: any, depth = 0): any {
  if (depth > 4 || value == null) return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = REDACT_KEYS.test(k) ? "[redacted]" : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

export interface ErrorContext {
  scope?: string;          // e.g. "http", "scheduler:auto-payout", "webhook"
  userId?: string;
  path?: string;
  method?: string;
  statusCode?: number;
  extra?: Record<string, any>;
}

export function captureError(err: unknown, context: ErrorContext = {}): void {
  const e = err instanceof Error ? err : new Error(String(err));
  const record = {
    level: "error",
    ts: new Date().toISOString(),
    scope: context.scope || "app",
    message: e.message,
    name: e.name,
    statusCode: context.statusCode,
    userId: context.userId,
    method: context.method,
    path: context.path,
    extra: context.extra ? redact(context.extra) : undefined,
    stack: e.stack,
  };
  // Single structured line — easy to ship to Datadog/Loki/CloudWatch as-is.
  console.error(`[capture] ${JSON.stringify(record)}`);

  // Forward to Sentry when configured (fire-and-forget; never let telemetry throw into callers).
  if (SENTRY_DSN) {
    getSentry().then((s) => {
      if (s) s.captureException(e, { tags: { scope: record.scope }, extra: { ...record, stack: undefined } });
    }).catch(() => {});
  }
}

// Catch the failures Express never sees, so the process doesn't die (or leak) silently.
export function installProcessGuards(): void {
  process.on("unhandledRejection", (reason) => {
    captureError(reason, { scope: "unhandledRejection" });
  });
  process.on("uncaughtException", (err) => {
    captureError(err, { scope: "uncaughtException" });
    // Intentionally do NOT exit: a single bad request handler shouldn't take down the money server.
  });
}

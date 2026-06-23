import type { Request } from "express";

// Geo-gating for restricted US states. Two product surfaces with different risk profiles
// (see COMPLIANCE.md):
//  - "fantasy": paid league dues. Mirror LeagueSafe's 10-state block.
//  - "squares": paid Super Bowl Squares — pure chance, higher risk → superset + UT, HI.
// This is the enforcement layer; the determination of WHICH states comes from the legal brief and
// should be reviewed by counsel before launch.

export const FANTASY_RESTRICTED_STATES = [
  "AZ", "CT", "DE", "IA", "LA", "ME", "MI", "MT", "VT", "WA",
] as const;

// Squares is pure chance with no skill defense → gate at least as tightly as fantasy, plus the
// near-total-ban states.
export const SQUARES_RESTRICTED_STATES = [
  ...FANTASY_RESTRICTED_STATES, "UT", "HI",
] as const;

export type GeoProduct = "fantasy" | "squares";

export function restrictedStatesFor(product: GeoProduct): readonly string[] {
  return product === "squares" ? SQUARES_RESTRICTED_STATES : FANTASY_RESTRICTED_STATES;
}

function norm(state: string | null | undefined): string | null {
  if (!state) return null;
  const s = state.trim().toUpperCase();
  return STATE_NAME_TO_CODE[s] || (s.length === 2 ? s : null);
}

// Normalize + validate a US state to its 2-letter code, or null if not a real state. Used to
// require a valid state at signup.
export function normalizeUsState(state: string | null | undefined): string | null {
  const code = norm(state);
  return code && VALID_STATE_CODES.has(code) ? code : null;
}

// Optional production IP→state lookup. Returns null unless IPINFO_TOKEN is configured (then it
// resolves the request IP's region via ipinfo.io). The header-based resolver covers CDN deploys;
// this is the pluggable hook for stronger enforcement. Best-effort — never throws.
export async function ipStateFromService(ip: string | null | undefined): Promise<string | null> {
  const token = process.env.IPINFO_TOKEN;
  if (!token || !ip || ip === "127.0.0.1" || ip === "::1") return null;
  try {
    const resp = await fetch(`https://ipinfo.io/${encodeURIComponent(ip)}?token=${token}`);
    if (!resp.ok) return null;
    const data: any = await resp.json();
    return normalizeUsState(data?.region); // ipinfo "region" is the full state name
  } catch {
    return null;
  }
}

export function isStateRestricted(state: string | null | undefined, product: GeoProduct): boolean {
  const code = norm(state);
  if (!code) return false; // unknown state is not itself a restriction (caller decides if state is required)
  return restrictedStatesFor(product).includes(code as any);
}

// Best-effort IP→region from CDN-provided headers (free, no external API). Works in production
// behind Cloudflare / Vercel / similar; returns null in local dev. For stronger enforcement, swap
// this for a MaxMind GeoLite2 lookup or an ipinfo/ipgeolocation API call.
export function ipRegionFromHeaders(req: Request): string | null {
  const h = req.headers;
  const candidates = [
    h["cf-region-code"],            // Cloudflare (with Managed Transform)
    h["x-vercel-ip-country-region"], // Vercel
    h["x-appengine-region"],         // GCP
    h["x-geo-region"],               // generic / custom
  ];
  for (const c of candidates) {
    const v = Array.isArray(c) ? c[0] : c;
    const code = norm(v as string);
    if (code) return code;
  }
  return null;
}

export interface GeoDecision {
  allowed: boolean;
  /** "self_declared" | "ip" | null — which signal triggered a block */
  blockedBy: "self_declared" | "ip" | null;
  state: string | null;
  product: GeoProduct;
  message?: string;
}

// Evaluate whether a user may transact for a product. Blocks if EITHER the user's self-declared
// state OR the request's IP-derived region is restricted (LeagueSafe's "physically located in"
// standard is stricter than billing alone, so we check both).
export function evaluateGeo(opts: {
  product: GeoProduct;
  userState: string | null | undefined;
  req: Request;
}): GeoDecision {
  const { product, userState, req } = opts;
  const declared = norm(userState);
  const ipState = ipRegionFromHeaders(req);

  if (declared && isStateRestricted(declared, product)) {
    return { allowed: false, blockedBy: "self_declared", state: declared, product, message: restrictionMessage(declared, product) };
  }
  if (ipState && isStateRestricted(ipState, product)) {
    return { allowed: false, blockedBy: "ip", state: ipState, product, message: restrictionMessage(ipState, product) };
  }
  return { allowed: true, blockedBy: null, state: declared || ipState, product };
}

// Async variant: runs the fast sync evaluation, then (only if still allowed and IPINFO_TOKEN is
// configured) consults the IP-geolocation service as an extra signal. No-ops to the sync result
// when no IP service is set, so it's safe to use everywhere.
export async function evaluateGeoAsync(opts: {
  product: GeoProduct;
  userState: string | null | undefined;
  req: Request;
}): Promise<GeoDecision> {
  const sync = evaluateGeo(opts);
  if (!sync.allowed || !process.env.IPINFO_TOKEN) return sync;
  const ip = (opts.req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || opts.req.socket?.remoteAddress || null;
  const ipState = await ipStateFromService(ip);
  if (ipState && isStateRestricted(ipState, opts.product)) {
    return { allowed: false, blockedBy: "ip", state: ipState, product: opts.product, message: restrictionMessage(ipState, opts.product) };
  }
  return sync;
}

function restrictionMessage(state: string, product: GeoProduct): string {
  const label = product === "squares" ? "paid Super Bowl Squares" : "paid league dues";
  return `${label} isn't available in your state (${state}) due to local law. You can still use LeaguePay's free tools.`;
}

export const VALID_STATE_CODES = new Set([
  "AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA",
  "ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR",
  "PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY",
]);

const STATE_NAME_TO_CODE: Record<string, string> = {
  ALABAMA: "AL", ALASKA: "AK", ARIZONA: "AZ", ARKANSAS: "AR", CALIFORNIA: "CA", COLORADO: "CO",
  CONNECTICUT: "CT", DELAWARE: "DE", FLORIDA: "FL", GEORGIA: "GA", HAWAII: "HI", IDAHO: "ID",
  ILLINOIS: "IL", INDIANA: "IN", IOWA: "IA", KANSAS: "KS", KENTUCKY: "KY", LOUISIANA: "LA",
  MAINE: "ME", MARYLAND: "MD", MASSACHUSETTS: "MA", MICHIGAN: "MI", MINNESOTA: "MN",
  MISSISSIPPI: "MS", MISSOURI: "MO", MONTANA: "MT", NEBRASKA: "NE", NEVADA: "NV",
  "NEW HAMPSHIRE": "NH", "NEW JERSEY": "NJ", "NEW MEXICO": "NM", "NEW YORK": "NY",
  "NORTH CAROLINA": "NC", "NORTH DAKOTA": "ND", OHIO: "OH", OKLAHOMA: "OK", OREGON: "OR",
  PENNSYLVANIA: "PA", "RHODE ISLAND": "RI", "SOUTH CAROLINA": "SC", "SOUTH DAKOTA": "SD",
  TENNESSEE: "TN", TEXAS: "TX", UTAH: "UT", VERMONT: "VT", VIRGINIA: "VA", WASHINGTON: "WA",
  "WEST VIRGINIA": "WV", WISCONSIN: "WI", WYOMING: "WY", "DISTRICT OF COLUMBIA": "DC",
};

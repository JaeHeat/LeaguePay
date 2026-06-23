import crypto from "crypto";

// Dependency-free RFC 6238 TOTP (SHA-1, 6 digits, 30s step) — compatible with Google Authenticator,
// Authy, 1Password, etc. Avoids adding an npm dependency for the wallet's step-up auth.

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/, "").toUpperCase().replace(/\s/g, "");
  let bits = 0, value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

function hotp(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const buf = Buffer.alloc(8);
  // Big-endian 64-bit counter.
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac[offset] & 0x7f) << 24) | ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) | (hmac[offset + 3] & 0xff);
  return (code % 1_000_000).toString().padStart(6, "0");
}

// Current 6-digit code for a secret (useful for testing / server-side checks).
export function totpNow(secret: string, atSeconds: number = Math.floor(Date.now() / 1000)): string {
  return hotp(secret, Math.floor(atSeconds / 30));
}

// Verify a 6-digit code against the secret, allowing ±1 time step for clock drift.
export function verifyTotp(secret: string, token: string, atSeconds: number): boolean {
  if (!secret || !/^\d{6}$/.test(token || "")) return false;
  const counter = Math.floor(atSeconds / 30);
  for (let w = -1; w <= 1; w++) {
    // Timing-safe compare per candidate window.
    const candidate = hotp(secret, counter + w);
    if (candidate.length === token.length &&
        crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(token))) {
      return true;
    }
  }
  return false;
}

export function totpAuthUrl(secret: string, email: string, issuer = "LeaguePay"): string {
  const label = encodeURIComponent(`${issuer}:${email}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

// One-time recovery codes (shown once, stored hashed).
export function generateRecoveryCodes(n = 10): { plain: string[]; hashed: string[] } {
  const plain: string[] = [];
  const hashed: string[] = [];
  for (let i = 0; i < n; i++) {
    const code = crypto.randomBytes(5).toString("hex"); // 10 hex chars
    plain.push(code);
    hashed.push(crypto.createHash("sha256").update(code).digest("hex"));
  }
  return { plain, hashed };
}

export function hashRecoveryCode(code: string): string {
  return crypto.createHash("sha256").update(code.trim().toLowerCase()).digest("hex");
}

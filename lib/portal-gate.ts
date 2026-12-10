export const PORTAL_GATE_COOKIE = "bki-portal-gate";
export const PORTAL_GATE_MAX_AGE_SECONDS = 60 * 60 * 24; // 24 jam
export const DEMO_SESSION_COOKIE = "bki-portal-session";

const encoder = new TextEncoder();

function getGatePassword(): string {
  return process.env.PORTAL_ACCESS_PASSWORD?.trim() ?? "";
}

function getGateSecret(): string {
  return process.env.PORTAL_ACCESS_SECRET?.trim() || getGatePassword();
}

export function isPortalGateEnabled(): boolean {
  return getGatePassword().length > 0;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function sha256(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return new Uint8Array(digest);
}

async function signPayload(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return toHex(new Uint8Array(sig));
}

export async function verifyPortalPassword(input: string): Promise<boolean> {
  const expected = getGatePassword();
  if (!expected || !input) return false;
  const [a, b] = await Promise.all([sha256(input), sha256(expected)]);
  return constantTimeEqual(a, b);
}

export async function createPortalGateToken(): Promise<string> {
  const secret = getGateSecret();
  const expiresAt = Date.now() + PORTAL_GATE_MAX_AGE_SECONDS * 1000;
  const nonce = new Uint8Array(16);
  crypto.getRandomValues(nonce);
  const payload = `${expiresAt}.${toHex(nonce)}`;
  const sig = await signPayload(payload, secret);
  return `${payload}.${sig}`;
}

export async function verifyPortalGateToken(token: string | undefined): Promise<boolean> {
  if (!isPortalGateEnabled()) return true;
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expiresStr, nonce, sig] = parts;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
  const secret = getGateSecret();
  if (!secret) return false;
  const expectedSig = await signPayload(`${expiresStr}.${nonce}`, secret);
  return constantTimeEqual(encoder.encode(sig), encoder.encode(expectedSig));
}

export function sanitizeNextPath(nextPath: string | null | undefined, fallback = "/dashboard"): string {
  if (!nextPath || !nextPath.startsWith("/") || nextPath.startsWith("//")) {
    return fallback;
  }
  if (nextPath.startsWith("/akses")) {
    return "/login";
  }
  return nextPath;
}

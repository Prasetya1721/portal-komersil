export const DEV_SESSION_COOKIE = "bki-dev-session";
export const DEV_UNLOCK_COOKIE = "bki-dev-unlock";
export const DEV_SESSION_MAX_AGE_SECONDS = 60 * 60 * 8; // 8 jam
export const DEV_UNLOCK_MAX_AGE_SECONDS = 60 * 15; // 15 menit untuk menyelesaikan login dev

const DEFAULT_DEV_USER = "dev@bki-portal.id";
const DEFAULT_DEV_PASSWORD = "BkiDev!9xQ#2026Portal$";
const DEFAULT_DEV_ACCESS_KEY = "BKI-OPS-7Q9X-4M2K";
const DEFAULT_DEV_STEALTH_PATH = "/ops-bki-sys-7q9x";
const DEFAULT_DEV_SECRET = "bki-komersil-dev-hmac-secret-2026-hardened";

const encoder = new TextEncoder();

export function getDevUsername(runtimeUsername?: string | null): string {
  return (
    process.env.DEV_ACCESS_USER?.trim() ||
    runtimeUsername?.trim() ||
    DEFAULT_DEV_USER
  );
}

function getDevPassword(): string {
  return process.env.DEV_ACCESS_PASSWORD?.trim() || DEFAULT_DEV_PASSWORD;
}

export function getDevAccessKey(): string {
  return process.env.DEV_ACCESS_KEY?.trim() || DEFAULT_DEV_ACCESS_KEY;
}

export function getDevStealthPath(runtimeStealthPath?: string | null): string {
  const raw =
    process.env.DEV_ROUTE_SLUG?.trim() ||
    runtimeStealthPath?.trim() ||
    DEFAULT_DEV_STEALTH_PATH;
  const normalized = raw.startsWith("/") ? raw : `/${raw}`;
  return normalized.replace(/\/+$/, "") || DEFAULT_DEV_STEALTH_PATH;
}

function getDevSecret(): string {
  return (
    process.env.DEV_ACCESS_SECRET?.trim() ||
    process.env.PORTAL_ACCESS_SECRET?.trim() ||
    DEFAULT_DEV_SECRET
  );
}

export function isUsingCustomDevEnv(): boolean {
  return Boolean(
    process.env.DEV_ACCESS_USER?.trim() ||
      process.env.DEV_ACCESS_PASSWORD?.trim() ||
      process.env.DEV_ACCESS_KEY?.trim() ||
      process.env.DEV_ROUTE_SLUG?.trim()
  );
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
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

export async function verifyDevCredentials(
  usernameInput: string,
  passwordInput: string,
  accessKeyInput: string,
  runtimePasswordHash?: string | null,
  runtimeUsername?: string | null,
  runtimeAccessKeyHash?: string | null
): Promise<boolean> {
  const normalizedInputUser = usernameInput.trim().toLowerCase();
  const expectedUser = getDevUsername(runtimeUsername).toLowerCase();
  const trimmedKey = accessKeyInput.trim();
  if (!normalizedInputUser || !passwordInput || !trimmedKey) return false;

  const [userA, userB] = await Promise.all([
    sha256(normalizedInputUser),
    sha256(expectedUser),
  ]);
  const userValid = constantTimeEqual(userA, userB);

  const envKey = process.env.DEV_ACCESS_KEY?.trim();
  let keyValid = false;
  if (!envKey && runtimeAccessKeyHash) {
    const [keyA, expectedKeyBytes] = await Promise.all([
      sha256(trimmedKey),
      Promise.resolve(fromHex(runtimeAccessKeyHash)),
    ]);
    keyValid = expectedKeyBytes ? constantTimeEqual(keyA, expectedKeyBytes) : false;
  } else {
    const [keyA, keyB] = await Promise.all([sha256(trimmedKey), sha256(getDevAccessKey())]);
    keyValid = constantTimeEqual(keyA, keyB);
  }

  const envPwd = process.env.DEV_ACCESS_PASSWORD?.trim();
  let pwdValid = false;
  if (!envPwd && runtimePasswordHash) {
    const [pwdA, expectedHashBytes] = await Promise.all([
      sha256(passwordInput),
      Promise.resolve(fromHex(runtimePasswordHash)),
    ]);
    pwdValid = expectedHashBytes ? constantTimeEqual(pwdA, expectedHashBytes) : false;
  } else {
    const [pwdA, pwdB] = await Promise.all([sha256(passwordInput), sha256(getDevPassword())]);
    pwdValid = constantTimeEqual(pwdA, pwdB);
  }

  return userValid && keyValid && pwdValid;
}

export async function hashDevPassword(password: string): Promise<string> {
  return toHex(await sha256(password));
}

export async function createDevUnlockToken(): Promise<string> {
  const secret = getDevSecret();
  const expiresAt = Date.now() + DEV_UNLOCK_MAX_AGE_SECONDS * 1000;
  const nonce = new Uint8Array(16);
  crypto.getRandomValues(nonce);
  const payload = `unlock.${expiresAt}.${toHex(nonce)}`;
  const sig = await signPayload(payload, secret);
  return `${payload}.${sig}`;
}

export async function verifyDevUnlockToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "unlock") return false;
  const [prefix, expiresStr, nonce, sig] = parts;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
  const secret = getDevSecret();
  const expectedSig = await signPayload(`${prefix}.${expiresStr}.${nonce}`, secret);
  return constantTimeEqual(encoder.encode(sig), encoder.encode(expectedSig));
}

export async function createDevSessionToken(username: string): Promise<string> {
  const secret = getDevSecret();
  const expiresAt = Date.now() + DEV_SESSION_MAX_AGE_SECONDS * 1000;
  const nonce = new Uint8Array(16);
  crypto.getRandomValues(nonce);
  const encodedUser = toHex(encoder.encode(username.trim().toLowerCase()));
  const payload = `${expiresAt}.${encodedUser}.${toHex(nonce)}`;
  const sig = await signPayload(payload, secret);
  return `${payload}.${sig}`;
}

export async function verifyDevSessionToken(
  token: string | undefined
): Promise<{ valid: boolean; username?: string }> {
  if (!token) return { valid: false };
  const parts = token.split(".");
  if (parts.length !== 4) return { valid: false };
  const [expiresStr, encodedUser, nonce, sig] = parts;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    return { valid: false };
  }
  const secret = getDevSecret();
  const expectedSig = await signPayload(`${expiresStr}.${encodedUser}.${nonce}`, secret);
  if (!constantTimeEqual(encoder.encode(sig), encoder.encode(expectedSig))) {
    return { valid: false };
  }
  const userBytes = fromHex(encodedUser);
  if (!userBytes) return { valid: false };
  return {
    valid: true,
    username: new TextDecoder().decode(userBytes),
  };
}

export function sanitizeDevNextPath(nextPath: string | null | undefined): string {
  if (!nextPath || !nextPath.startsWith("/dev") || nextPath.startsWith("//")) {
    return "/dev";
  }
  if (nextPath.startsWith("/dev/login")) {
    return "/dev";
  }
  return nextPath;
}

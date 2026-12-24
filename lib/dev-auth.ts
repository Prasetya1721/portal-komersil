export const DEV_SESSION_COOKIE = "bki-dev-session";
export const DEV_SESSION_MAX_AGE_SECONDS = 60 * 60 * 8; // 8 jam

const DEFAULT_DEV_USER = "dev@bki-portal.id";
const DEFAULT_DEV_PASSWORD = "BkiDev#2026!Portal";
const DEFAULT_DEV_SECRET = "bki-komersil-dev-hmac-secret-2026";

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

function getDevSecret(): string {
  return (
    process.env.DEV_ACCESS_SECRET?.trim() ||
    process.env.PORTAL_ACCESS_SECRET?.trim() ||
    DEFAULT_DEV_SECRET
  );
}

export function isUsingCustomDevEnv(): boolean {
  return Boolean(process.env.DEV_ACCESS_USER?.trim() || process.env.DEV_ACCESS_PASSWORD?.trim());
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
  runtimePasswordHash?: string | null,
  runtimeUsername?: string | null
): Promise<boolean> {
  const normalizedInputUser = usernameInput.trim().toLowerCase();
  const expectedUser = getDevUsername(runtimeUsername).toLowerCase();
  if (!normalizedInputUser || !passwordInput) return false;

  const [userA, userB] = await Promise.all([
    sha256(normalizedInputUser),
    sha256(expectedUser),
  ]);
  if (!constantTimeEqual(userA, userB)) return false;

  const envPwd = process.env.DEV_ACCESS_PASSWORD?.trim();
  if (!envPwd && runtimePasswordHash) {
    const [pwdA, expectedHashBytes] = await Promise.all([
      sha256(passwordInput),
      Promise.resolve(fromHex(runtimePasswordHash)),
    ]);
    if (!expectedHashBytes) return false;
    return constantTimeEqual(pwdA, expectedHashBytes);
  }

  const [pwdA, pwdB] = await Promise.all([sha256(passwordInput), sha256(getDevPassword())]);
  return constantTimeEqual(pwdA, pwdB);
}

export async function hashDevPassword(password: string): Promise<string> {
  return toHex(await sha256(password));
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

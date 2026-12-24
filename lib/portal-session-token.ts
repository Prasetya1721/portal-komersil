export const SB_PORTAL_SESSION_COOKIE = "bki-sb-portal-session";
export const SB_PORTAL_SESSION_MAX_AGE = 60 * 60 * 8; // 8 jam

const encoder = new TextEncoder();

function getSessionSecret(): string {
  return (
    process.env.DEV_ACCESS_SECRET?.trim() ||
    process.env.PORTAL_ACCESS_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "bki-unified-portal-session-secret-2026"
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
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function signPayload(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(getSessionSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return toHex(new Uint8Array(sig));
}

export async function createUnifiedPortalToken(userId: string): Promise<string> {
  const exp = Date.now() + SB_PORTAL_SESSION_MAX_AGE * 1000;
  const encodedUid = toHex(encoder.encode(userId.trim()));
  const nonce = new Uint8Array(12);
  crypto.getRandomValues(nonce);
  const payload = `${exp}.${encodedUid}.${toHex(nonce)}`;
  const sig = await signPayload(payload);
  return `${payload}.${sig}`;
}

export async function verifyUnifiedPortalToken(
  token: string | undefined
): Promise<{ valid: boolean; userId?: string }> {
  if (!token) return { valid: false };
  const parts = token.split(".");
  if (parts.length !== 4) return { valid: false };
  const [expStr, encodedUid, nonce, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Date.now()) return { valid: false };
  const expectedSig = await signPayload(`${expStr}.${encodedUid}.${nonce}`);
  if (!constantTimeEqual(encoder.encode(sig), encoder.encode(expectedSig))) {
    return { valid: false };
  }
  const uidBytes = fromHex(encodedUid);
  if (!uidBytes) return { valid: false };
  return {
    valid: true,
    userId: new TextDecoder().decode(uidBytes),
  };
}

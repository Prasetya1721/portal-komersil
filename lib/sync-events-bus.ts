import crypto from "node:crypto";

export interface BridgeRealtimeEvent {
  id: string;
  entity: string;
  action: string;
  entity_id?: string | null;
  summary?: string | null;
  at: string;
  source?: string;
}

type SyncListener = (event: BridgeRealtimeEvent) => void;

const globalBus = globalThis as unknown as {
  __bkiPortalSyncListeners?: Set<SyncListener>;
  __bkiPortalRecentSyncEvents?: BridgeRealtimeEvent[];
};

if (!globalBus.__bkiPortalSyncListeners) {
  globalBus.__bkiPortalSyncListeners = new Set<SyncListener>();
}
if (!globalBus.__bkiPortalRecentSyncEvents) {
  globalBus.__bkiPortalRecentSyncEvents = [];
}

export function signSyncPayload(secret: string, rawBody: string): string {
  const hmac = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");
  return `sha256=${hmac}`;
}

function safeEqualString(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function verifySyncAuth(
  expectedSecret: string,
  req: Request,
  rawBody?: string
): boolean {
  const expected = expectedSecret.trim();
  if (!expected) return false;

  const headerSecret = req.headers.get("x-bki-sync-secret")?.trim();
  if (headerSecret && safeEqualString(headerSecret, expected)) return true;

  const authHeader = req.headers.get("authorization")?.trim();
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token && safeEqualString(token, expected)) return true;
  }

  const signature = req.headers.get("x-bki-signature")?.trim();
  if (signature && rawBody !== undefined) {
    const expectedSig = signSyncPayload(expected, rawBody);
    if (safeEqualString(signature, expectedSig)) return true;
  }

  return false;
}

export function publishPortalSyncEvent(event: BridgeRealtimeEvent) {
  globalBus.__bkiPortalRecentSyncEvents!.unshift(event);
  if (globalBus.__bkiPortalRecentSyncEvents!.length > 50) {
    globalBus.__bkiPortalRecentSyncEvents!.length = 50;
  }
  for (const listener of globalBus.__bkiPortalSyncListeners!) {
    try {
      listener(event);
    } catch {
      // Abaikan listener yang sudah tutup
    }
  }
}

export function subscribePortalSyncEvents(listener: SyncListener): () => void {
  globalBus.__bkiPortalSyncListeners!.add(listener);
  return () => {
    globalBus.__bkiPortalSyncListeners!.delete(listener);
  };
}

export function getRecentPortalSyncEvents(): BridgeRealtimeEvent[] {
  return globalBus.__bkiPortalRecentSyncEvents ?? [];
}

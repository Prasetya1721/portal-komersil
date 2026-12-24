import { NextResponse } from "next/server";
import { requireDevApiSession } from "@/lib/dev-session-server";
import {
  getEffectiveBridgeCredentials,
  hydrateDevRuntimeConfigFromSupabase,
  isValidHttpUrl,
} from "@/lib/runtime-config";
import { signSyncPayload } from "@/lib/sync-events-bus";

export async function POST(request: Request) {
  const auth = await requireDevApiSession();
  if (!auth.ok) return auth.response;
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);

  const body = await request.json().catch(() => ({}));
  const effective = getEffectiveBridgeCredentials();

  const databaseApiUrl = (
    typeof body?.databaseApiUrl === "string" && body.databaseApiUrl.trim()
      ? body.databaseApiUrl.trim()
      : effective.databaseApiUrl
  ).replace(/\/+$/, "");

  const syncSecret =
    typeof body?.syncSecret === "string" && body.syncSecret.trim()
      ? body.syncSecret.trim()
      : effective.syncSecret;

  if (!isValidHttpUrl(databaseApiUrl) || !syncSecret) {
    return NextResponse.json(
      { error: "Web Database URL dan BKI_SYNC_SECRET wajib diisi untuk menguji koneksi Bridge." },
      { status: 400 }
    );
  }

  // 1. Uji Snapshot API
  const snapStart = Date.now();
  let snapshotCheck: {
    ok: boolean;
    status: number;
    latencyMs: number;
    counts?: Record<string, number>;
    error?: string;
  };
  try {
    const res = await fetch(`${databaseApiUrl}/api/portal-sync/snapshot`, {
      headers: { "X-BKI-Sync-Secret": syncSecret },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    const latencyMs = Date.now() - snapStart;
    if (res.ok) {
      const data = await res.json();
      snapshotCheck = {
        ok: true,
        status: res.status,
        latencyMs,
        counts: {
          companies: Array.isArray(data.companies) ? data.companies.length : 0,
          certificate_types: Array.isArray(data.certificate_types)
            ? data.certificate_types.length
            : 0,
          certificates: Array.isArray(data.certificates) ? data.certificates.length : 0,
          certificate_documents: Array.isArray(data.certificate_documents)
            ? data.certificate_documents.length
            : 0,
          submissions: Array.isArray(data.submissions) ? data.submissions.length : 0,
          orders: Array.isArray(data.orders) ? data.orders.length : 0,
          notifications: Array.isArray(data.notifications) ? data.notifications.length : 0,
          reminders: Array.isArray(data.reminders) ? data.reminders.length : 0,
        },
      };
    } else {
      const err = await res.json().catch(() => null);
      snapshotCheck = {
        ok: false,
        status: res.status,
        latencyMs,
        error: err?.error ?? `HTTP ${res.status}`,
      };
    }
  } catch (err) {
    snapshotCheck = {
      ok: false,
      status: 0,
      latencyMs: Date.now() - snapStart,
      error: err instanceof Error ? err.message : "Gagal menghubungi snapshot endpoint",
    };
  }

  // 2. Uji Webhook Ping (HMAC-SHA256)
  const hookStart = Date.now();
  let webhookCheck: { ok: boolean; status: number; latencyMs: number; error?: string };
  try {
    const eventId = crypto.randomUUID();
    const pingBody = JSON.stringify({
      event_id: eventId,
      event: "ping",
      ping: true,
      at: new Date().toISOString(),
      source: "certtrack-portal-dev",
    });
    const res = await fetch(`${databaseApiUrl}/api/portal-sync/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-BKI-Event-Id": eventId,
        "X-BKI-Sync-Secret": syncSecret,
        "X-BKI-Signature": signSyncPayload(syncSecret, pingBody),
      },
      body: pingBody,
      signal: AbortSignal.timeout(8000),
    });
    const latencyMs = Date.now() - hookStart;
    webhookCheck = res.ok
      ? { ok: true, status: res.status, latencyMs }
      : { ok: false, status: res.status, latencyMs, error: `HTTP ${res.status}` };
  } catch (err) {
    webhookCheck = {
      ok: false,
      status: 0,
      latencyMs: Date.now() - hookStart,
      error: err instanceof Error ? err.message : "Gagal ping webhook",
    };
  }

  // 3. Uji Stream SSE (/api/portal-sync/events)
  const sseStart = Date.now();
  let sseCheck: { ok: boolean; status: number; latencyMs: number; error?: string };
  try {
    const ctrl = new AbortController();
    const res = await fetch(`${databaseApiUrl}/api/portal-sync/events`, {
      headers: { "X-BKI-Sync-Secret": syncSecret, Accept: "text/event-stream" },
      cache: "no-store",
      signal: ctrl.signal,
    });
    const latencyMs = Date.now() - sseStart;
    sseCheck = res.ok
      ? { ok: true, status: res.status, latencyMs }
      : { ok: false, status: res.status, latencyMs, error: `HTTP ${res.status}` };
    ctrl.abort();
  } catch (err) {
    sseCheck = {
      ok: false,
      status: 0,
      latencyMs: Date.now() - sseStart,
      error: err instanceof Error ? err.message : "Gagal terhubung ke SSE stream",
    };
  }

  return NextResponse.json({
    ok: snapshotCheck.ok && webhookCheck.ok,
    checkedAt: new Date().toISOString(),
    databaseApiUrl,
    snapshotCheck,
    webhookCheck,
    sseCheck,
  });
}

import { NextResponse } from "next/server";
import {
  getEffectiveBridgeCredentials,
  hydrateDevRuntimeConfigFromSupabase,
} from "@/lib/runtime-config";
import { publishPortalSyncEvent, verifySyncAuth } from "@/lib/sync-events-bus";

export async function POST(request: Request) {
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);
  const rawBody = await request.text();
  const { syncSecret } = getEffectiveBridgeCredentials();

  if (!syncSecret) {
    return NextResponse.json(
      { error: "BKI_SYNC_SECRET belum disetel pada Portal." },
      { status: 503 }
    );
  }

  if (!verifySyncAuth(syncSecret, request, rawBody)) {
    return NextResponse.json(
      { error: "Signature atau secret webhook tidak valid." },
      { status: 401 }
    );
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody || "{}") as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const eventId = String(
    payload.event_id ?? request.headers.get("x-bki-event-id") ?? crypto.randomUUID()
  );
  const entity = String(payload.entity ?? "system");
  const action = String(payload.action ?? "SYNC");

  if (payload.ping === true) {
    publishPortalSyncEvent({
      id: eventId,
      entity: "system",
      action: "PING",
      summary: "Webhook ping dari Web Database berhasil diverifikasi",
      at: new Date().toISOString(),
      source: String(payload.source ?? "certtrack-db"),
    });
    return NextResponse.json({ ok: true, pong: true, received: eventId });
  }

  publishPortalSyncEvent({
    id: eventId,
    entity,
    action,
    entity_id: payload.entity_id ? String(payload.entity_id) : null,
    summary: payload.summary ? String(payload.summary) : null,
    at: String(payload.at ?? new Date().toISOString()),
    source: String(payload.source ?? "certtrack-db"),
  });

  return NextResponse.json({ ok: true, received: eventId });
}

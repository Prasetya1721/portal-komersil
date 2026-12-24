import { NextResponse } from "next/server";
import { hydrateDevRuntimeConfigFromSupabase } from "@/lib/runtime-config";
import { postWebhookToDatabaseBridge } from "@/lib/sync-bridge-server";

const SUPPORTED_PUSH_EVENTS = new Set([
  "ping",
  "submission.created",
  "submission.updated",
  "po.submitted",
  "document.uploaded",
  "sync.request",
]);

export async function POST(request: Request) {
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);
  const body = await request.json().catch(() => null);
  const event = typeof body?.event === "string" ? body.event.trim() : "";
  if (!event || !SUPPORTED_PUSH_EVENTS.has(event)) {
    return NextResponse.json(
      { error: "Event sinkronisasi tidak didukung." },
      { status: 400 }
    );
  }

  const data =
    body?.data && typeof body.data === "object"
      ? (body.data as Record<string, unknown>)
      : {};

  const result = await postWebhookToDatabaseBridge(event, data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error ?? "Gagal mengirim event ke Web Database." },
      { status: result.status }
    );
  }

  return NextResponse.json({
    ok: true,
    latencyMs: result.latencyMs,
    payload: result.payload,
  });
}

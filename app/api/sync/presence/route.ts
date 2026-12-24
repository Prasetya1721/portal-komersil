import { NextResponse } from "next/server";
import { hydrateDevRuntimeConfigFromSupabase } from "@/lib/runtime-config";
import { sendPortalPresenceViaBridge } from "@/lib/sync-bridge-server";

export async function POST(request: Request) {
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Payload presence tidak valid." }, { status: 400 });
  }

  const res = await sendPortalPresenceViaBridge(body as Record<string, unknown>);
  if (!res.ok) {
    return NextResponse.json(
      { error: res.error ?? "Gagal mengirim status online portal." },
      { status: res.status }
    );
  }

  return NextResponse.json({
    ok: true,
    latencyMs: res.latencyMs,
    ...(res.payload ?? {}),
  });
}

import { connection, NextResponse } from "next/server";
import { hydrateDevRuntimeConfigFromSupabase } from "@/lib/runtime-config";
import { fetchDatabaseSnapshotFromBridge } from "@/lib/sync-bridge-server";

export async function GET(request: Request) {
  await connection();
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);
  const url = new URL(request.url);
  const companyId = url.searchParams.get("company_id")?.trim() || null;
  const since = url.searchParams.get("since")?.trim() || null;

  const result = await fetchDatabaseSnapshotFromBridge({ companyId, since });
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, latencyMs: result.latencyMs },
      { status: result.status }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      serverTime: result.serverTime,
      latencyMs: result.latencyMs,
      counts: result.counts,
      snapshot: result.snapshot,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

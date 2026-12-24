import { connection, NextResponse } from "next/server";
import { hydrateDevRuntimeConfigFromSupabase } from "@/lib/runtime-config";
import { fetchDocumentFromBridge } from "@/lib/sync-bridge-server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "ID dokumen wajib disertakan." }, { status: 400 });
  }

  const res = await fetchDocumentFromBridge(id);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }

  return new NextResponse(res.buffer, {
    headers: {
      "Content-Type": res.contentType,
      "Content-Disposition": res.contentDisposition,
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  SB_PORTAL_SESSION_COOKIE,
  verifyUnifiedPortalToken,
} from "@/lib/portal-session-token";
import { hydrateDevRuntimeConfigFromSupabase } from "@/lib/runtime-config";
import { getUnifiedSupabaseAdminClient } from "@/lib/supabase-portal-server";

export async function POST(request: Request) {
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);
  const cookieStore = await cookies();
  const token = cookieStore.get(SB_PORTAL_SESSION_COOKIE)?.value;
  const verified = await verifyUnifiedPortalToken(token);

  if (!verified.valid || !verified.userId) {
    return NextResponse.json(
      { error: "Sesi Supabase Portal tidak ditemukan." },
      { status: 401 }
    );
  }

  const client = getUnifiedSupabaseAdminClient();
  if (!client) {
    return NextResponse.json(
      { error: "Supabase Service Role belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const notifId = typeof body?.id === "string" ? body.id.trim() : "";
  const all = body?.all === true;
  const nowIso = new Date().toISOString();

  if (all) {
    const { error } = await client
      .from("notifications")
      .update({ read_at: nowIso })
      .eq("user_id", verified.userId)
      .is("read_at", null);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, read_at: nowIso });
  }

  if (!notifId) {
    return NextResponse.json({ error: "ID notifikasi wajib diisi." }, { status: 400 });
  }

  const { error } = await client
    .from("notifications")
    .update({ read_at: nowIso })
    .eq("id", notifId)
    .eq("user_id", verified.userId)
    .is("read_at", null);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, read_at: nowIso });
}

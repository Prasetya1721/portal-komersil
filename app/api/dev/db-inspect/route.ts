import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireDevApiSession } from "@/lib/dev-session-server";
import {
  getEffectiveSupabaseCredentials,
  hydrateDevRuntimeConfigFromSupabase,
  isValidSupabasePair,
} from "@/lib/runtime-config";

function createAdminOrAnonClient() {
  const { url, anonKey, serviceRoleKey } = getEffectiveSupabaseCredentials();
  if (!isValidSupabasePair(url, anonKey)) {
    return null;
  }
  const usingServiceRole = Boolean(serviceRoleKey);
  const client = createClient(url, serviceRoleKey || anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { client, usingServiceRole };
}

export async function GET() {
  const auth = await requireDevApiSession();
  if (!auth.ok) return auth.response;
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);

  const conn = createAdminOrAnonClient();
  if (!conn) {
    return NextResponse.json(
      { error: "Koneksi Supabase belum dikonfigurasi." },
      { status: 400 }
    );
  }

  const { client, usingServiceRole } = conn;

  const [companiesRes, portalUsersRes, settingsRes, auditRes, certsRes, subsRes, ordersRes] =
    await Promise.all([
      client
        .from("companies")
        .select("id, code, name, status, reminder_channels, updated_at")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(20),
      client
        .from("portal_users")
        .select("id, company_id, full_name, email, role, status, last_login_at")
        .order("created_at", { ascending: false })
        .limit(30),
      client
        .from("app_settings")
        .select("*"),
      client
        .from("audit_logs")
        .select("id, actor_id, action, entity, entity_id, at")
        .order("at", { ascending: false })
        .limit(25),
      client
        .from("certificates")
        .select("status")
        .is("deleted_at", null)
        .limit(1000),
      client.from("submissions").select("status").limit(1000),
      client.from("orders").select("status").limit(1000),
    ]);

  const countBy = (rows: Array<{ status?: string }> | null | undefined) => {
    const map: Record<string, number> = {};
    for (const row of rows ?? []) {
      const s = row.status ?? "UNKNOWN";
      map[s] = (map[s] ?? 0) + 1;
    }
    return map;
  };

  return NextResponse.json({
    usingServiceRole,
    fetchedAt: new Date().toISOString(),
    companies: {
      rows: companiesRes.data ?? [],
      error: companiesRes.error?.message ?? null,
    },
    portalUsers: {
      rows: portalUsersRes.data ?? [],
      error: portalUsersRes.error?.message ?? null,
    },
    appSettings: {
      rows: settingsRes.data ?? [],
      error: settingsRes.error?.message ?? null,
    },
    auditLogs: {
      rows: auditRes.data ?? [],
      error: auditRes.error?.message ?? null,
    },
    breakdowns: {
      certificates: certsRes.error ? null : countBy(certsRes.data),
      submissions: subsRes.error ? null : countBy(subsRes.data),
      orders: ordersRes.error ? null : countBy(ordersRes.data),
    },
  });
}

export async function POST(request: Request) {
  const auth = await requireDevApiSession();
  if (!auth.ok) return auth.response;

  const conn = createAdminOrAnonClient();
  if (!conn) {
    return NextResponse.json(
      { error: "Koneksi Supabase belum dikonfigurasi." },
      { status: 400 }
    );
  }
  const { client, usingServiceRole } = conn;
  if (!usingServiceRole) {
    return NextResponse.json(
      {
        error:
          "Operasi tulis database dari Konsol Dev memerlukan Service Role Key agar tidak melanggar RLS portal.",
      },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const action = typeof body?.action === "string" ? body.action : "";

  if (action === "upsert_setting") {
    const key = typeof body?.key === "string" ? body.key.trim() : "";
    if (!key) {
      return NextResponse.json({ error: "Key app_settings wajib diisi." }, { status: 400 });
    }
    let parsedValue: unknown = body?.value;
    if (typeof body?.rawJson === "string") {
      try {
        parsedValue = JSON.parse(body.rawJson);
      } catch {
        return NextResponse.json(
          { error: "Nilai harus berupa JSON valid (contoh: \"teks\", true, 123, atau {\"k\":\"v\"})." },
          { status: 400 }
        );
      }
    }
    const { error } = await client.from("app_settings").upsert({
      key,
      value: parsedValue,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Aksi dev database tidak dikenal." }, { status: 400 });
}

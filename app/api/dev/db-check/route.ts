import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireDevApiSession } from "@/lib/dev-session-server";
import {
  getEffectiveSupabaseCredentials,
  hydrateDevRuntimeConfigFromSupabase,
  isValidSupabasePair,
} from "@/lib/runtime-config";

const PORTAL_TABLES = [
  "companies",
  "portal_users",
  "staff_profiles",
  "certificate_types",
  "certificates",
  "certificate_documents",
  "reminders",
  "submissions",
  "orders",
  "order_status_history",
  "notifications",
  "company_change_requests",
  "app_settings",
  "dev_portal_config",
  "portal_runtime_config",
  "audit_logs",
] as const;

export async function POST(request: Request) {
  const auth = await requireDevApiSession();
  if (!auth.ok) return auth.response;
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);

  const body = await request.json().catch(() => ({}));
  const effective = getEffectiveSupabaseCredentials();

  const url =
    typeof body?.supabaseUrl === "string" && body.supabaseUrl.trim()
      ? body.supabaseUrl.trim()
      : effective.url;
  const anonKey =
    typeof body?.supabaseAnonKey === "string" && body.supabaseAnonKey.trim()
      ? body.supabaseAnonKey.trim()
      : effective.anonKey;
  const serviceRoleKey =
    typeof body?.supabaseServiceRoleKey === "string" && body.supabaseServiceRoleKey.trim()
      ? body.supabaseServiceRoleKey.trim()
      : effective.serviceRoleKey;

  if (!isValidSupabasePair(url, anonKey)) {
    return NextResponse.json(
      { error: "Supabase URL dan Anon Key belum lengkap atau tidak valid." },
      { status: 400 }
    );
  }

  const startedAt = Date.now();
  let authHealth: { ok: boolean; status: number; detail?: string } = {
    ok: false,
    status: 0,
  };

  try {
    const cleanBase = url.replace(/\/+$/, "");
    const res = await fetch(`${cleanBase}/auth/v1/health`, {
      headers: { apikey: anonKey },
      cache: "no-store",
    });
    authHealth = {
      ok: res.ok,
      status: res.status,
      detail: res.ok ? "Auth gateway aktif" : `HTTP ${res.status}`,
    };
  } catch (err) {
    authHealth = {
      ok: false,
      status: 0,
      detail: err instanceof Error ? err.message : "Gagal menghubungi endpoint Supabase",
    };
  }

  const usingServiceRole = Boolean(serviceRoleKey);
  const client = createClient(url, serviceRoleKey || anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const tableChecks = await Promise.all(
    PORTAL_TABLES.map(async (table) => {
      try {
        const { count, error } = await client
          .from(table)
          .select("*", { count: "exact", head: true });
        if (error) {
          return {
            table,
            ok: false,
            count: null as number | null,
            error: error.message,
            code: error.code ?? null,
          };
        }
        return {
          table,
          ok: true,
          count: count ?? 0,
          error: null as string | null,
          code: null as string | null,
        };
      } catch (err) {
        return {
          table,
          ok: false,
          count: null as number | null,
          error: err instanceof Error ? err.message : "Gagal memeriksa tabel",
          code: null as string | null,
        };
      }
    })
  );

  const latencyMs = Date.now() - startedAt;
  const reachableTables = tableChecks.filter((t) => t.ok).length;

  return NextResponse.json({
    ok: authHealth.ok || reachableTables > 0,
    checkedAt: new Date().toISOString(),
    latencyMs,
    usingServiceRole,
    authHealth,
    summary: {
      totalTables: PORTAL_TABLES.length,
      reachableTables,
    },
    tables: tableChecks,
  });
}

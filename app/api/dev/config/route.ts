import { NextResponse } from "next/server";
import { hashDevPassword, isUsingCustomDevEnv } from "@/lib/dev-auth";
import { requireDevApiSession } from "@/lib/dev-session-server";
import { isPortalGateEnabled } from "@/lib/portal-gate";
import {
  getEffectiveSupabaseCredentials,
  getPublicRuntimeConfig,
  hasEnvLocalFile,
  isValidSupabasePair,
  maskSecret,
  readDevRuntimeConfig,
  syncSupabaseToEnvLocal,
  writeDevRuntimeConfig,
  type DataSourceMode,
} from "@/lib/runtime-config";

function buildSanitizedDevConfigResponse() {
  const runtime = readDevRuntimeConfig();
  const effective = getEffectiveSupabaseCredentials();
  const pub = getPublicRuntimeConfig();

  return {
    config: {
      dataSourceMode: runtime.dataSourceMode,
      supabaseUrl: runtime.supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "",
      supabaseAnonKey:
        runtime.supabaseAnonKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "",
      hasServiceRoleKey: Boolean(effective.serviceRoleKey),
      serviceRoleKeyPreview: maskSecret(effective.serviceRoleKey),
      realtimeEnabled: runtime.realtimeEnabled,
      realtimePollIntervalSec: runtime.realtimePollIntervalSec,
      maintenanceMode: runtime.maintenanceMode,
      maintenanceMessage: runtime.maintenanceMessage,
      announcementBanner: runtime.announcementBanner,
      idleTimeoutMinutes: runtime.idleTimeoutMinutes,
      updatedAt: runtime.updatedAt,
      updatedBy: runtime.updatedBy,
    },
    runtimeSummary: pub,
    environment: {
      hasEnvLocal: hasEnvLocalFile(),
      hasEnvSupabaseUrl: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()),
      hasEnvSupabaseAnonKey: Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()),
      hasEnvServiceRoleKey: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
      portalGateEnabled: isPortalGateEnabled(),
      usingCustomDevEnv: isUsingCustomDevEnv(),
      canRotateDevPassword: !process.env.DEV_ACCESS_PASSWORD?.trim(),
      appUrl: process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000",
      timezone: process.env.NEXT_PUBLIC_TIMEZONE?.trim() || "Asia/Pontianak",
    },
  };
}

export async function GET() {
  const auth = await requireDevApiSession();
  if (!auth.ok) return auth.response;

  return NextResponse.json(buildSanitizedDevConfigResponse(), {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

export async function PUT(request: Request) {
  const auth = await requireDevApiSession();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Payload konfigurasi tidak valid." }, { status: 400 });
  }

  const current = readDevRuntimeConfig();

  const dataSourceMode: DataSourceMode =
    body.dataSourceMode === "supabase" ||
    body.dataSourceMode === "local" ||
    body.dataSourceMode === "auto"
      ? body.dataSourceMode
      : current.dataSourceMode;

  const supabaseUrl =
    typeof body.supabaseUrl === "string" ? body.supabaseUrl.trim() : current.supabaseUrl;
  const supabaseAnonKey =
    typeof body.supabaseAnonKey === "string"
      ? body.supabaseAnonKey.trim()
      : current.supabaseAnonKey;

  let supabaseServiceRoleKey = current.supabaseServiceRoleKey;
  if (body.clearServiceRoleKey === true) {
    supabaseServiceRoleKey = "";
  } else if (typeof body.supabaseServiceRoleKey === "string" && body.supabaseServiceRoleKey.trim()) {
    supabaseServiceRoleKey = body.supabaseServiceRoleKey.trim();
  }

  if (supabaseUrl && !/^https?:\/\/.+/.test(supabaseUrl)) {
    return NextResponse.json(
      { error: "Supabase URL harus diawali http:// atau https://." },
      { status: 400 }
    );
  }

  if (dataSourceMode === "supabase") {
    const effectiveUrl = supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
    const effectiveKey = supabaseAnonKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
    if (!isValidSupabasePair(effectiveUrl, effectiveKey)) {
      return NextResponse.json(
        {
          error:
            "Mode Supabase Live membutuhkan Supabase URL dan Anon Key yang valid.",
        },
        { status: 400 }
      );
    }
  }

  let devPasswordHash = current.devPasswordHash;
  if (typeof body.newDevPassword === "string" && body.newDevPassword.length > 0) {
    if (process.env.DEV_ACCESS_PASSWORD?.trim()) {
      return NextResponse.json(
        {
          error:
            "DEV_ACCESS_PASSWORD dikunci melalui environment variable (.env). Ubah langsung di file environment server.",
        },
        { status: 400 }
      );
    }
    if (body.newDevPassword.length < 10) {
      return NextResponse.json(
        { error: "Kata sandi dev baru minimal 10 karakter." },
        { status: 400 }
      );
    }
    devPasswordHash = await hashDevPassword(body.newDevPassword);
  }

  writeDevRuntimeConfig({
    ...current,
    dataSourceMode,
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    realtimeEnabled:
      typeof body.realtimeEnabled === "boolean"
        ? body.realtimeEnabled
        : current.realtimeEnabled,
    realtimePollIntervalSec:
      typeof body.realtimePollIntervalSec === "number"
        ? body.realtimePollIntervalSec
        : current.realtimePollIntervalSec,
    maintenanceMode:
      typeof body.maintenanceMode === "boolean"
        ? body.maintenanceMode
        : current.maintenanceMode,
    maintenanceMessage:
      typeof body.maintenanceMessage === "string"
        ? body.maintenanceMessage
        : current.maintenanceMessage,
    announcementBanner:
      typeof body.announcementBanner === "string"
        ? body.announcementBanner
        : current.announcementBanner,
    idleTimeoutMinutes:
      typeof body.idleTimeoutMinutes === "number"
        ? body.idleTimeoutMinutes
        : current.idleTimeoutMinutes,
    devPasswordHash,
    updatedBy: auth.username,
  });

  let envSyncResult: { ok: boolean; error?: string } | null = null;
  if (body.syncEnvLocal === true && supabaseUrl && supabaseAnonKey) {
    envSyncResult = syncSupabaseToEnvLocal({
      supabaseUrl,
      supabaseAnonKey,
      supabaseServiceRoleKey: supabaseServiceRoleKey || undefined,
    });
  }

  return NextResponse.json({
    ok: true,
    envSyncResult,
    ...buildSanitizedDevConfigResponse(),
  });
}

import { NextResponse } from "next/server";
import {
  DEV_SESSION_COOKIE,
  DEV_SESSION_MAX_AGE_SECONDS,
  createDevSessionToken,
  getDevStealthPath,
  getDevUsername,
  hashDevPassword,
  isUsingCustomDevEnv,
} from "@/lib/dev-auth";
import { requireDevApiSession } from "@/lib/dev-session-server";
import { isPortalGateEnabled } from "@/lib/portal-gate";
import {
  getEffectiveBridgeCredentials,
  getEffectiveSupabaseCredentials,
  getPublicRuntimeConfig,
  hasEnvLocalFile,
  hydrateDevRuntimeConfigFromSupabase,
  isValidHttpUrl,
  isValidSupabasePair,
  maskSecret,
  persistDevRuntimeConfigToSupabase,
  readDevRuntimeConfig,
  syncConfigToEnvLocal,
  writeDevRuntimeConfig,
  type DataSourceMode,
} from "@/lib/runtime-config";

function buildSanitizedDevConfigResponse() {
  const runtime = readDevRuntimeConfig();
  const effective = getEffectiveSupabaseCredentials();
  const bridge = getEffectiveBridgeCredentials(runtime);
  const pub = getPublicRuntimeConfig();

  return {
    config: {
      dataSourceMode: runtime.dataSourceMode,
      databaseApiUrl: bridge.databaseApiUrl,
      hasSyncSecret: Boolean(bridge.syncSecret),
      syncSecretPreview: maskSecret(bridge.syncSecret),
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
      devUsername: getDevUsername(runtime.devUsername),
      devStealthPath: getDevStealthPath(runtime.devStealthPath),
      hasCustomDevKey: Boolean(runtime.devAccessKeyHash || process.env.DEV_ACCESS_KEY?.trim()),
      updatedAt: runtime.updatedAt,
      updatedBy: runtime.updatedBy,
    },
    runtimeSummary: pub,
    environment: {
      isVercel: process.env.VERCEL === "1",
      hasEnvLocal: hasEnvLocalFile(),
      hasEnvDatabaseApiUrl: Boolean(process.env.BKI_DATABASE_API_URL?.trim()),
      hasEnvSyncSecret: Boolean(process.env.BKI_SYNC_SECRET?.trim()),
      hasEnvSupabaseUrl: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()),
      hasEnvSupabaseAnonKey: Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()),
      hasEnvServiceRoleKey: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
      portalGateEnabled: isPortalGateEnabled(),
      usingCustomDevEnv: isUsingCustomDevEnv(),
      canRotateDevUser: !process.env.DEV_ACCESS_USER?.trim(),
      canRotateDevPassword: !process.env.DEV_ACCESS_PASSWORD?.trim(),
      canRotateDevKey: !process.env.DEV_ACCESS_KEY?.trim(),
      canRotateDevStealthPath: !process.env.DEV_ROUTE_SLUG?.trim(),
      appUrl: process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000",
      timezone: process.env.NEXT_PUBLIC_TIMEZONE?.trim() || "Asia/Pontianak",
    },
  };
}

export async function GET() {
  const auth = await requireDevApiSession();
  if (!auth.ok) return auth.response;

  await hydrateDevRuntimeConfigFromSupabase();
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
    body.dataSourceMode === "bridge" ||
    body.dataSourceMode === "supabase" ||
    body.dataSourceMode === "local" ||
    body.dataSourceMode === "auto"
      ? body.dataSourceMode
      : current.dataSourceMode;

  const databaseApiUrl =
    typeof body.databaseApiUrl === "string"
      ? body.databaseApiUrl.trim().replace(/\/+$/, "")
      : current.databaseApiUrl;

  let syncSecret = current.syncSecret;
  if (body.clearSyncSecret === true) {
    syncSecret = "";
  } else if (typeof body.syncSecret === "string" && body.syncSecret.trim()) {
    syncSecret = body.syncSecret.trim();
  }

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

  if (databaseApiUrl && !isValidHttpUrl(databaseApiUrl)) {
    return NextResponse.json(
      { error: "Web Database URL harus diawali http:// atau https://." },
      { status: 400 }
    );
  }

  if (supabaseUrl && !isValidHttpUrl(supabaseUrl)) {
    return NextResponse.json(
      { error: "Supabase URL harus diawali http:// atau https://." },
      { status: 400 }
    );
  }

  if (dataSourceMode === "bridge") {
    const effectiveDbUrl =
      databaseApiUrl || process.env.BKI_DATABASE_API_URL?.trim() || "https://database-bki.vercel.app";
    const effectiveSecret = syncSecret || process.env.BKI_SYNC_SECRET?.trim() || "";
    if (!isValidHttpUrl(effectiveDbUrl) || effectiveSecret.length < 8) {
      return NextResponse.json(
        {
          error:
            "Mode Web Database Bridge membutuhkan URL Web Database dan BKI_SYNC_SECRET (min. 8 karakter).",
        },
        { status: 400 }
      );
    }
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

  let devUsername = current.devUsername;
  if (typeof body.newDevUsername === "string" && body.newDevUsername.trim()) {
    if (process.env.DEV_ACCESS_USER?.trim()) {
      return NextResponse.json(
        {
          error:
            "DEV_ACCESS_USER dikunci melalui environment variable (.env). Ubah langsung di environment server.",
        },
        { status: 400 }
      );
    }
    devUsername = body.newDevUsername.trim().toLowerCase();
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
    if (body.newDevPassword.length < 8) {
      return NextResponse.json(
        { error: "Kata sandi dev baru minimal 8 karakter." },
        { status: 400 }
      );
    }
    devPasswordHash = await hashDevPassword(body.newDevPassword);
  }

  let devAccessKeyHash = current.devAccessKeyHash;
  if (typeof body.newDevAccessKey === "string" && body.newDevAccessKey.trim()) {
    if (process.env.DEV_ACCESS_KEY?.trim()) {
      return NextResponse.json(
        {
          error:
            "DEV_ACCESS_KEY dikunci melalui environment variable (.env). Ubah langsung di environment server.",
        },
        { status: 400 }
      );
    }
    const cleanKey = body.newDevAccessKey.trim();
    if (cleanKey.length < 4) {
      return NextResponse.json(
        { error: "Kunci akses developer minimal 4 karakter." },
        { status: 400 }
      );
    }
    devAccessKeyHash = await hashDevPassword(cleanKey);
  }

  let devStealthPath = current.devStealthPath;
  if (typeof body.newDevStealthPath === "string" && body.newDevStealthPath.trim()) {
    if (process.env.DEV_ROUTE_SLUG?.trim()) {
      return NextResponse.json(
        {
          error:
            "DEV_ROUTE_SLUG dikunci melalui environment variable (.env). Ubah langsung di environment server.",
        },
        { status: 400 }
      );
    }
    const slug = body.newDevStealthPath.trim().replace(/^\/+|\/+$/g, "");
    const reserved = new Set([
      "dev",
      "login",
      "akses",
      "pemeliharaan",
      "dashboard",
      "my-company",
      "sertifikat",
      "dokumen",
      "submission",
      "order",
      "notifikasi",
      "profil",
      "lainnya",
      "api",
      "lupa-kata-sandi",
      "atur-ulang-kata-sandi",
      "terima-undangan",
    ]);
    if (!/^[a-z0-9_-]{4,64}$/i.test(slug) || reserved.has(slug.toLowerCase())) {
      return NextResponse.json(
        {
          error:
            "URL masuk rahasia harus 4-64 karakter (huruf, angka, '-' atau '_') dan tidak boleh memakai nama halaman portal.",
        },
        { status: 400 }
      );
    }
    devStealthPath = `/${slug}`;
  }

  const savedCfg = writeDevRuntimeConfig({
    ...current,
    dataSourceMode,
    databaseApiUrl,
    syncSecret,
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
    devUsername,
    devPasswordHash,
    devAccessKeyHash,
    devStealthPath,
    updatedBy: auth.username,
  });

  const supabaseSyncResult = await persistDevRuntimeConfigToSupabase(savedCfg);

  let envSyncResult: { ok: boolean; error?: string } | null = null;
  if (body.syncEnvLocal === true) {
    envSyncResult = syncConfigToEnvLocal({
      databaseApiUrl: databaseApiUrl || undefined,
      syncSecret: syncSecret || undefined,
      supabaseUrl: supabaseUrl || undefined,
      supabaseAnonKey: supabaseAnonKey || undefined,
      supabaseServiceRoleKey: supabaseServiceRoleKey || undefined,
    });
  }

  const response = NextResponse.json({
    ok: true,
    supabaseSyncResult,
    envSyncResult,
    ...buildSanitizedDevConfigResponse(),
  });

  if (devUsername && devUsername !== auth.username) {
    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      new URL(request.url).protocol === "https:";
    const refreshedToken = await createDevSessionToken(devUsername);
    response.cookies.set(DEV_SESSION_COOKIE, refreshedToken, {
      httpOnly: true,
      sameSite: "strict",
      secure: isHttps,
      path: "/",
      maxAge: DEV_SESSION_MAX_AGE_SECONDS,
    });
  }

  return response;
}

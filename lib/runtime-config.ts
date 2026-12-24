import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type DataSourceMode = "auto" | "bridge" | "supabase" | "local";

export interface DevRuntimeConfig {
  dataSourceMode: DataSourceMode;
  databaseApiUrl: string;
  syncSecret: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  realtimeEnabled: boolean;
  realtimePollIntervalSec: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  announcementBanner: string;
  idleTimeoutMinutes: number;
  devUsername: string | null;
  devPasswordHash: string | null;
  devAccessKeyHash: string | null;
  devStealthPath: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface PublicRuntimeConfig {
  dataSourceMode: DataSourceMode;
  effectiveSource: "bridge" | "supabase" | "local";
  hasValidBridge: boolean;
  databaseApiUrl: string;
  hasValidSupabase: boolean;
  supabaseUrl: string;
  supabaseAnonKey: string;
  realtimeEnabled: boolean;
  realtimePollIntervalSec: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  announcementBanner: string;
  idleTimeoutMinutes: number;
  updatedAt: string | null;
}

const LOCAL_CONFIG_PATH = path.join(process.cwd(), ".bki-dev-config.json");
const TMP_CONFIG_PATH = path.join(os.tmpdir(), "bki-portal-dev-config.json");
const ENV_LOCAL_PATH = path.join(process.cwd(), ".env.local");

const DEFAULT_DATABASE_API_URL = "https://database-bki.vercel.app";

const DEFAULT_CONFIG: DevRuntimeConfig = {
  dataSourceMode: "auto",
  databaseApiUrl: "",
  syncSecret: "",
  supabaseUrl: "",
  supabaseAnonKey: "",
  supabaseServiceRoleKey: "",
  realtimeEnabled: true,
  realtimePollIntervalSec: 30,
  maintenanceMode: false,
  maintenanceMessage:
    "Portal sedang dalam pemeliharaan terjadwal oleh tim pengembang untuk sinkronisasi database. Silakan coba beberapa saat lagi.",
  announcementBanner: "",
  idleTimeoutMinutes: 30,
  devUsername: null,
  devPasswordHash: null,
  devAccessKeyHash: null,
  devStealthPath: null,
  updatedAt: null,
  updatedBy: null,
};

let cachedFileMtimeMs = -1;
let cachedConfig: DevRuntimeConfig | null = null;
let cachedRemoteHydratedAt = 0;

function isServerlessReadOnly(): boolean {
  return process.env.VERCEL === "1" || process.env.NOW_REGION !== undefined;
}

function resolveActiveConfigPath(): string {
  if (!isServerlessReadOnly() && fs.existsSync(LOCAL_CONFIG_PATH)) {
    return LOCAL_CONFIG_PATH;
  }
  if (fs.existsSync(TMP_CONFIG_PATH)) {
    return TMP_CONFIG_PATH;
  }
  return isServerlessReadOnly() ? TMP_CONFIG_PATH : LOCAL_CONFIG_PATH;
}

function normalizeRuntimeConfig(parsed: Partial<DevRuntimeConfig>): DevRuntimeConfig {
  return {
    ...DEFAULT_CONFIG,
    ...parsed,
    dataSourceMode:
      parsed.dataSourceMode === "bridge" ||
      parsed.dataSourceMode === "supabase" ||
      parsed.dataSourceMode === "local" ||
      parsed.dataSourceMode === "auto"
        ? parsed.dataSourceMode
        : "auto",
    realtimePollIntervalSec: Math.max(
      5,
      Math.min(300, Number(parsed.realtimePollIntervalSec) || 30)
    ),
    idleTimeoutMinutes: Math.max(
      5,
      Math.min(240, Number(parsed.idleTimeoutMinutes) || 30)
    ),
  };
}

export function isValidSupabasePair(url: string, anonKey: string): boolean {
  const cleanUrl = url.trim();
  const cleanKey = anonKey.trim();
  if (!cleanUrl || !cleanKey) return false;
  if (cleanUrl.includes("your-project.supabase.co") || cleanKey === "your-anon-key") {
    return false;
  }
  return /^https?:\/\/.+/.test(cleanUrl);
}

export function isValidHttpUrl(url: string): boolean {
  return /^https?:\/\/.+/.test(url.trim());
}

export function readDevRuntimeConfig(): DevRuntimeConfig {
  try {
    const configPath = resolveActiveConfigPath();
    const stat = fs.statSync(/*turbopackIgnore: true*/ configPath);
    if (cachedConfig && cachedFileMtimeMs === stat.mtimeMs) {
      return cachedConfig;
    }
    const raw = fs.readFileSync(/*turbopackIgnore: true*/ configPath, "utf8");
    const parsed = JSON.parse(raw) as Partial<DevRuntimeConfig>;
    const merged = normalizeRuntimeConfig(parsed);
    cachedConfig = merged;
    cachedFileMtimeMs = stat.mtimeMs;
    return merged;
  } catch {
    if (cachedConfig) return cachedConfig;
    return { ...DEFAULT_CONFIG };
  }
}

export function writeDevRuntimeConfig(next: DevRuntimeConfig): DevRuntimeConfig {
  const sanitized: DevRuntimeConfig = normalizeRuntimeConfig({
    ...next,
    databaseApiUrl: next.databaseApiUrl.trim().replace(/\/+$/, ""),
    syncSecret: next.syncSecret.trim(),
    supabaseUrl: next.supabaseUrl.trim(),
    supabaseAnonKey: next.supabaseAnonKey.trim(),
    supabaseServiceRoleKey: next.supabaseServiceRoleKey.trim(),
    maintenanceMessage:
      next.maintenanceMessage.trim() || DEFAULT_CONFIG.maintenanceMessage,
    announcementBanner: next.announcementBanner.trim(),
    devUsername: next.devUsername?.trim().toLowerCase() || null,
    devStealthPath: next.devStealthPath
      ? `/${next.devStealthPath.trim().replace(/^\/+|\/+$/g, "")}`
      : null,
    updatedAt: new Date().toISOString(),
  });

  const targetPaths = isServerlessReadOnly()
    ? [TMP_CONFIG_PATH]
    : [LOCAL_CONFIG_PATH, TMP_CONFIG_PATH];

  for (const targetPath of targetPaths) {
    try {
      fs.writeFileSync(targetPath, JSON.stringify(sanitized, null, 2), "utf8");
      const stat = fs.statSync(targetPath);
      cachedFileMtimeMs = stat.mtimeMs;
      break;
    } catch {
      // Coba path berikutnya (/tmp pada filesystem read-only Vercel)
    }
  }

  cachedConfig = sanitized;
  return sanitized;
}

function getBootstrapSupabaseServiceCreds(runtime?: DevRuntimeConfig) {
  const url = (
    runtime?.supabaseUrl?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    ""
  ).replace(/\/+$/, "");
  const serviceKey =
    runtime?.supabaseServiceRoleKey?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "";
  if (!url || !serviceKey) return null;
  return { url, serviceKey };
}

/**
 * Menyelaraskan konfigurasi runtime portal dari Supabase terpadu (tabel `portal_runtime_config`
 * dan fallback `dev_portal_config` milik database-bki) agar konfigurasi di /dev persisten di Vercel.
 */
export async function hydrateDevRuntimeConfigFromSupabase(
  force = false
): Promise<DevRuntimeConfig> {
  const localCfg = readDevRuntimeConfig();
  const now = Date.now();
  if (!force && now - cachedRemoteHydratedAt < 5_000) {
    return localCfg;
  }

  const creds = getBootstrapSupabaseServiceCreds(localCfg);
  if (!creds) return localCfg;

  try {
    const [portalCfgRes, bridgeCfgRes] = await Promise.all([
      fetch(`${creds.url}/rest/v1/portal_runtime_config?id=eq.1&select=config_json`, {
        headers: {
          apikey: creds.serviceKey,
          Authorization: `Bearer ${creds.serviceKey}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(3500),
      }).catch(() => null),
      fetch(
        `${creds.url}/rest/v1/dev_portal_config?id=eq.1&select=shared_sync_secret,supabase_url,supabase_anon_key,realtime_channel`,
        {
          headers: {
            apikey: creds.serviceKey,
            Authorization: `Bearer ${creds.serviceKey}`,
          },
          cache: "no-store",
          signal: AbortSignal.timeout(3500),
        }
      ).catch(() => null),
    ]);

    let nextCfg = { ...localCfg };
    let changed = false;

    if (portalCfgRes?.ok) {
      const rows = (await portalCfgRes.json().catch(() => [])) as Array<{
        config_json?: Partial<DevRuntimeConfig>;
      }>;
      const remoteJson = rows[0]?.config_json;
      if (remoteJson && typeof remoteJson === "object") {
        const remoteUpdated = remoteJson.updatedAt || "";
        const localUpdated = nextCfg.updatedAt || "";
        if (!localUpdated || (remoteUpdated && remoteUpdated >= localUpdated)) {
          nextCfg = normalizeRuntimeConfig({
            ...nextCfg,
            ...remoteJson,
          });
          changed = true;
        }
      }
    }

    if (bridgeCfgRes?.ok) {
      const rows = (await bridgeCfgRes.json().catch(() => [])) as Array<{
        shared_sync_secret?: string;
      }>;
      const sharedSecret = rows[0]?.shared_sync_secret?.trim();
      if (sharedSecret && !nextCfg.syncSecret && !process.env.BKI_SYNC_SECRET?.trim()) {
        nextCfg.syncSecret = sharedSecret;
        changed = true;
      }
    }

    cachedRemoteHydratedAt = now;
    if (changed) {
      cachedConfig = nextCfg;
      try {
        const target = isServerlessReadOnly() ? TMP_CONFIG_PATH : LOCAL_CONFIG_PATH;
        fs.writeFileSync(target, JSON.stringify(nextCfg, null, 2), "utf8");
        cachedFileMtimeMs = fs.statSync(target).mtimeMs;
      } catch {
        // Abaikan jika disk read-only
      }
    }
    return nextCfg;
  } catch {
    return localCfg;
  }
}

export async function persistDevRuntimeConfigToSupabase(
  cfg: DevRuntimeConfig
): Promise<{ ok: boolean; error?: string }> {
  const creds = getBootstrapSupabaseServiceCreds(cfg);
  if (!creds) return { ok: false, error: "Supabase Service Role belum disetel." };

  const safeCopy: Partial<DevRuntimeConfig> = {
    ...cfg,
    // Jangan simpan service role key di tabel config agar tetap rahasia di env server
    supabaseServiceRoleKey: "",
  };

  try {
    const res = await fetch(`${creds.url}/rest/v1/portal_runtime_config?on_conflict=id`, {
      method: "POST",
      headers: {
        apikey: creds.serviceKey,
        Authorization: `Bearer ${creds.serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify([
        {
          id: 1,
          config_json: safeCopy,
          updated_at: cfg.updatedAt ?? new Date().toISOString(),
          updated_by: cfg.updatedBy ?? null,
        },
      ]),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { ok: false, error: text || `HTTP ${res.status}` };
    }
    cachedRemoteHydratedAt = Date.now();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal menyimpan config ke Supabase.",
    };
  }
}

export function getEffectiveBridgeCredentials(runtimeInput?: DevRuntimeConfig) {
  const runtime = runtimeInput ?? readDevRuntimeConfig();
  const databaseApiUrl = (
    runtime.databaseApiUrl.trim() ||
    process.env.BKI_DATABASE_API_URL?.trim() ||
    DEFAULT_DATABASE_API_URL
  ).replace(/\/+$/, "");

  const syncSecret =
    runtime.syncSecret.trim() || process.env.BKI_SYNC_SECRET?.trim() || "";

  const hasValidBridge = isValidHttpUrl(databaseApiUrl) && syncSecret.length >= 8;

  return {
    databaseApiUrl,
    syncSecret,
    hasValidBridge,
  };
}

export function getEffectiveSupabaseCredentials() {
  const runtime = readDevRuntimeConfig();
  const url =
    runtime.supabaseUrl.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const anonKey =
    runtime.supabaseAnonKey.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    "";
  const serviceRoleKey =
    runtime.supabaseServiceRoleKey.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "";

  const hasValid = isValidSupabasePair(url, anonKey);
  const bridge = getEffectiveBridgeCredentials(runtime);

  let effectiveSource: "bridge" | "supabase" | "local" = "local";
  if (runtime.dataSourceMode === "local") {
    effectiveSource = "local";
  } else if (runtime.dataSourceMode === "bridge") {
    effectiveSource = bridge.hasValidBridge ? "bridge" : "local";
  } else if (runtime.dataSourceMode === "supabase") {
    effectiveSource = hasValid ? "supabase" : "local";
  } else {
    // Mode "auto": prioritaskan Bridge Web DB bila tersedia, lalu Supabase terpadu langsung
    if (bridge.hasValidBridge) effectiveSource = "bridge";
    else if (hasValid) effectiveSource = "supabase";
    else effectiveSource = "local";
  }

  return {
    url,
    anonKey,
    serviceRoleKey,
    hasValid,
    bridge,
    effectiveSource,
    runtime,
  };
}

export function getPublicRuntimeConfig(): PublicRuntimeConfig {
  const { url, anonKey, hasValid, bridge, effectiveSource, runtime } =
    getEffectiveSupabaseCredentials();

  return {
    dataSourceMode: runtime.dataSourceMode,
    effectiveSource,
    hasValidBridge: bridge.hasValidBridge,
    databaseApiUrl: bridge.databaseApiUrl,
    hasValidSupabase: hasValid,
    supabaseUrl: url,
    supabaseAnonKey: anonKey,
    realtimeEnabled: runtime.realtimeEnabled,
    realtimePollIntervalSec: runtime.realtimePollIntervalSec,
    maintenanceMode: runtime.maintenanceMode,
    maintenanceMessage: runtime.maintenanceMessage,
    announcementBanner: runtime.announcementBanner,
    idleTimeoutMinutes: runtime.idleTimeoutMinutes,
    updatedAt: runtime.updatedAt,
  };
}

export function syncConfigToEnvLocal(params: {
  databaseApiUrl?: string;
  syncSecret?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  supabaseServiceRoleKey?: string;
}): { ok: boolean; error?: string } {
  if (isServerlessReadOnly()) {
    return {
      ok: false,
      error: "Penulisan .env.local dinonaktifkan di Vercel; gunakan Environment Variables Vercel.",
    };
  }
  try {
    let lines: string[] = [];
    if (fs.existsSync(ENV_LOCAL_PATH)) {
      lines = fs.readFileSync(ENV_LOCAL_PATH, "utf8").split(/\r?\n/);
    }

    const updates: Record<string, string> = {};
    if (params.databaseApiUrl?.trim()) {
      updates.BKI_DATABASE_API_URL = params.databaseApiUrl.trim().replace(/\/+$/, "");
    }
    if (params.syncSecret?.trim()) {
      updates.BKI_SYNC_SECRET = params.syncSecret.trim();
    }
    if (params.supabaseUrl?.trim()) {
      updates.NEXT_PUBLIC_SUPABASE_URL = params.supabaseUrl.trim();
    }
    if (params.supabaseAnonKey?.trim()) {
      updates.NEXT_PUBLIC_SUPABASE_ANON_KEY = params.supabaseAnonKey.trim();
    }
    if (params.supabaseServiceRoleKey?.trim()) {
      updates.SUPABASE_SERVICE_ROLE_KEY = params.supabaseServiceRoleKey.trim();
    }

    if (Object.keys(updates).length === 0) {
      return { ok: true };
    }

    const handled = new Set<string>();
    const nextLines = lines.map((line) => {
      const match = line.match(/^([A-Z0-9_]+)=/);
      if (match && match[1] in updates) {
        handled.add(match[1]);
        return `${match[1]}=${updates[match[1]]}`;
      }
      return line;
    });

    for (const [k, v] of Object.entries(updates)) {
      if (!handled.has(k)) {
        nextLines.push(`${k}=${v}`);
      }
    }

    const content =
      nextLines.filter((l, idx) => idx < nextLines.length - 1 || l !== "").join("\n") + "\n";
    fs.writeFileSync(ENV_LOCAL_PATH, content, "utf8");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal menulis .env.local",
    };
  }
}

export function hasEnvLocalFile(): boolean {
  if (isServerlessReadOnly()) return false;
  return fs.existsSync(ENV_LOCAL_PATH);
}

export function maskSecret(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••••${trimmed.slice(-4)}`;
}

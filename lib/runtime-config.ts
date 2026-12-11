import fs from "node:fs";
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
  devPasswordHash: string | null;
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

const CONFIG_PATH = path.join(process.cwd(), ".bki-dev-config.json");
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
  devPasswordHash: null,
  updatedAt: null,
  updatedBy: null,
};

let cachedFileMtimeMs = -1;
let cachedConfig: DevRuntimeConfig | null = null;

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
    const stat = fs.statSync(CONFIG_PATH);
    if (cachedConfig && cachedFileMtimeMs === stat.mtimeMs) {
      return cachedConfig;
    }
    const raw = fs.readFileSync(CONFIG_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<DevRuntimeConfig>;
    const merged: DevRuntimeConfig = {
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
    cachedConfig = merged;
    cachedFileMtimeMs = stat.mtimeMs;
    return merged;
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function writeDevRuntimeConfig(next: DevRuntimeConfig): DevRuntimeConfig {
  const sanitized: DevRuntimeConfig = {
    ...DEFAULT_CONFIG,
    ...next,
    databaseApiUrl: next.databaseApiUrl.trim().replace(/\/+$/, ""),
    syncSecret: next.syncSecret.trim(),
    supabaseUrl: next.supabaseUrl.trim(),
    supabaseAnonKey: next.supabaseAnonKey.trim(),
    supabaseServiceRoleKey: next.supabaseServiceRoleKey.trim(),
    maintenanceMessage:
      next.maintenanceMessage.trim() || DEFAULT_CONFIG.maintenanceMessage,
    announcementBanner: next.announcementBanner.trim(),
    realtimePollIntervalSec: Math.max(
      5,
      Math.min(300, Number(next.realtimePollIntervalSec) || 30)
    ),
    idleTimeoutMinutes: Math.max(5, Math.min(240, Number(next.idleTimeoutMinutes) || 30)),
    updatedAt: new Date().toISOString(),
  };

  fs.writeFileSync(CONFIG_PATH, JSON.stringify(sanitized, null, 2), "utf8");
  try {
    const stat = fs.statSync(CONFIG_PATH);
    cachedFileMtimeMs = stat.mtimeMs;
  } catch {
    cachedFileMtimeMs = Date.now();
  }
  cachedConfig = sanitized;
  return sanitized;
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
    if (hasValid) effectiveSource = "supabase";
    else if (bridge.hasValidBridge) effectiveSource = "bridge";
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
    supabaseUrl: effectiveSource === "supabase" ? url : "",
    supabaseAnonKey: effectiveSource === "supabase" ? anonKey : "",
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
  return fs.existsSync(ENV_LOCAL_PATH);
}

export function maskSecret(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••••${trimmed.slice(-4)}`;
}

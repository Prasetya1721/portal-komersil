import { createBrowserClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface RuntimeSupabasePair {
  url: string;
  anonKey: string;
}

let runtimeOverride: RuntimeSupabasePair | null = null;
let browserClient: SupabaseClient | null = null;
let activeClientKey = "";

function isPairValid(url: string, key: string): boolean {
  const cleanUrl = url.trim();
  const cleanKey = key.trim();
  if (!cleanUrl || !cleanKey) return false;
  if (cleanUrl.includes("your-project.supabase.co") || cleanKey === "your-anon-key") {
    return false;
  }
  return /^https?:\/\/.+/.test(cleanUrl);
}

export function setRuntimeSupabaseConfig(config: RuntimeSupabasePair | null) {
  const next =
    config && isPairValid(config.url, config.anonKey)
      ? { url: config.url.trim(), anonKey: config.anonKey.trim() }
      : null;

  const nextKey = next ? `${next.url}::${next.anonKey}` : "";
  if (nextKey !== activeClientKey) {
    browserClient = null;
  }
  runtimeOverride = next;
}

export function resetSupabaseBrowserClient() {
  browserClient = null;
  activeClientKey = "";
}

export function getSupabaseConfigValues(): RuntimeSupabasePair | null {
  if (runtimeOverride && isPairValid(runtimeOverride.url, runtimeOverride.anonKey)) {
    return runtimeOverride;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (isPairValid(url, anonKey)) {
    return { url, anonKey };
  }
  return null;
}

export function hasSupabaseConfig(): boolean {
  return getSupabaseConfigValues() !== null;
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  const pair = getSupabaseConfigValues();
  if (!pair) return null;

  const pairKey = `${pair.url}::${pair.anonKey}`;
  if (!browserClient || activeClientKey !== pairKey) {
    browserClient = createBrowserClient(pair.url, pair.anonKey);
    activeClientKey = pairKey;
  }
  return browserClient;
}

/**
 * Klien khusus monitor realtime di Konsol Dev agar tidak berbagi sesi auth customer.
 */
export function createDevRealtimeClient(url: string, anonKey: string): SupabaseClient | null {
  if (!isPairValid(url, anonKey)) return null;
  return createClient(url.trim(), anonKey.trim(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getEffectiveSupabaseCredentials } from "@/lib/runtime-config";

export async function createSupabaseServerClient() {
  const { url, anonKey, hasValid, effectiveSource } = getEffectiveSupabaseCredentials();
  if (effectiveSource !== "supabase" || !hasValid) return null;
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Dipanggil dari Server Component; penyegaran cookie ditangani proxy.ts
        }
      },
    },
  });
}

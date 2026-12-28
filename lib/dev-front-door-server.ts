import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  DEV_SESSION_COOKIE,
  DEV_SESSION_MAX_AGE_SECONDS,
  createDevSessionToken,
  isPortalFrontDoorDevEmail,
  verifyPortalFrontDoorDevLogin,
} from "@/lib/dev-auth";
import {
  getEffectiveSupabaseCredentials,
  hydrateDevRuntimeConfigFromSupabase,
  readDevRuntimeConfig,
} from "@/lib/runtime-config";
import {
  getUnifiedSupabaseAdminClient,
  hashPortalPassword,
} from "@/lib/supabase-portal-server";

const DEV_STAFF_ROLES = new Set(["dev", "developer", "super_admin", "system_dev"]);

function safeCompareText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyStoredPasswordHash(plain: string, storedHash: string | null | undefined): boolean {
  const stored = (storedHash ?? "").trim();
  if (!stored) return false;

  // 1. Format CertTrack (`sha256("certtrack:" + plain)`)
  if (safeCompareText(hashPortalPassword(plain).toLowerCase(), stored.toLowerCase())) {
    return true;
  }

  // 2. Format SHA-256 raw hex
  const rawSha = crypto.createHash("sha256").update(plain).digest("hex");
  if (safeCompareText(rawSha.toLowerCase(), stored.toLowerCase())) {
    return true;
  }

  // 3. Format scrypt `salt:hex`
  if (stored.includes(":")) {
    const [salt, expectedHex] = stored.split(":", 2);
    if (salt && expectedHex && /^[0-9a-f]+$/i.test(expectedHex)) {
      try {
        const derived = crypto.scryptSync(plain, salt, expectedHex.length / 2).toString("hex");
        if (safeCompareText(derived.toLowerCase(), expectedHex.toLowerCase())) {
          return true;
        }
      } catch {
        // ignore invalid scrypt params
      }
    }
  }

  // 4. Fallback teks biasa bila admin database menyimpan kata sandi belum di-hash
  if (!/^[0-9a-f]{64}$/i.test(stored) && safeCompareText(plain, stored)) {
    return true;
  }

  return false;
}

async function verifyViaSupabaseAuthPassword(email: string, password: string): Promise<boolean> {
  const { url, anonKey } = getEffectiveSupabaseCredentials();
  if (!url || !anonKey) return false;
  try {
    const anonClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await anonClient.auth.signInWithPassword({ email, password });
    return Boolean(!error && data.user);
  } catch {
    return false;
  }
}

async function lookupDatabaseDevAccount(
  email: string,
  password: string
): Promise<
  | { found: false }
  | { found: true; valid: true; resolvedEmail: string }
  | { found: true; valid: false; status: number; error: string }
> {
  const client = getUnifiedSupabaseAdminClient();
  if (!client) return { found: false };

  const cleanEmail = email.trim().toLowerCase();

  // 1. Cek tabel staff_profiles di database terpadu
  const { data: staffRow } = await client
    .from("staff_profiles")
    .select("id, email, role, status, password_hash")
    .ilike("email", cleanEmail)
    .maybeSingle();

  if (staffRow) {
    const role = String(staffRow.role ?? "").trim().toLowerCase();
    if (DEV_STAFF_ROLES.has(role)) {
      if (staffRow.status !== "aktif") {
        return {
          found: true,
          valid: false,
          status: 403,
          error: "Akun Developer di database sedang nonaktif.",
        };
      }

      const storedHash = typeof staffRow.password_hash === "string" ? staffRow.password_hash : "";
      if (storedHash && verifyStoredPasswordHash(password, storedHash)) {
        return { found: true, valid: true, resolvedEmail: String(staffRow.email || cleanEmail) };
      }

      if (!storedHash && (await verifyViaSupabaseAuthPassword(cleanEmail, password))) {
        return { found: true, valid: true, resolvedEmail: String(staffRow.email || cleanEmail) };
      }

      return {
        found: true,
        valid: false,
        status: 401,
        error: "Email atau kata sandi tidak sesuai.",
      };
    }
  }

  // 2. Cek tabel portal_users jika ada akun dengan role developer/dev/super_admin
  const { data: portalRow } = await client
    .from("portal_users")
    .select("id, email, role, status, password_hash")
    .ilike("email", cleanEmail)
    .maybeSingle();

  if (portalRow) {
    const role = String(portalRow.role ?? "").trim().toLowerCase();
    if (DEV_STAFF_ROLES.has(role)) {
      if (portalRow.status !== "aktif") {
        return {
          found: true,
          valid: false,
          status: 403,
          error: "Akun Developer di database belum aktif atau dinonaktifkan.",
        };
      }
      const storedHash = typeof portalRow.password_hash === "string" ? portalRow.password_hash : "";
      if (storedHash && verifyStoredPasswordHash(password, storedHash)) {
        return { found: true, valid: true, resolvedEmail: String(portalRow.email || cleanEmail) };
      }
      return {
        found: true,
        valid: false,
        status: 401,
        error: "Email atau kata sandi tidak sesuai.",
      };
    }
  }

  return { found: false };
}

/**
 * Menangani autentikasi user Developer melalui pintu depan (`/login` Portal)
 * tanpa menampilkan tautan `/dev` secara publik. Mendukung akun Dev dari:
 * 1) Tabel database Supabase (`staff_profiles` & `portal_users` role dev/developer/super_admin)
 * 2) Akun Dev Portal & CRM terpadu (`DEV_ACCESS_USER` / `DEV_DEMO_EMAIL`)
 */
export async function tryHandlePortalFrontDoorDevLogin(
  request: Request,
  email: string,
  password: string
): Promise<NextResponse | null> {
  const runtime = await hydrateDevRuntimeConfigFromSupabase().catch(() =>
    readDevRuntimeConfig()
  );

  const isConfiguredDevEmail = isPortalFrontDoorDevEmail(email, runtime.devUsername);
  let authenticatedEmail: string | null = null;

  // Cek konfigurasi Dev Portal / CRM terlebih dahulu bila email cocok
  if (isConfiguredDevEmail) {
    const envOrRuntimeOk = await verifyPortalFrontDoorDevLogin(email, password, {
      devUsername: runtime.devUsername,
      devPasswordHash: runtime.devPasswordHash,
      devAccessKeyHash: runtime.devAccessKeyHash,
    });
    if (envOrRuntimeOk) {
      authenticatedEmail = email.trim().toLowerCase();
    }
  }

  // Cek akun Dev di database (`staff_profiles` / `portal_users`)
  if (!authenticatedEmail) {
    const dbCheck = await lookupDatabaseDevAccount(email, password);
    if (dbCheck.found) {
      if (!dbCheck.valid) {
        return NextResponse.json({ error: dbCheck.error }, { status: dbCheck.status });
      }
      authenticatedEmail = dbCheck.resolvedEmail.trim().toLowerCase();
    } else if (isConfiguredDevEmail) {
      return NextResponse.json(
        { error: "Email atau kata sandi tidak sesuai." },
        { status: 401 }
      );
    } else {
      return null;
    }
  }

  const token = await createDevSessionToken(authenticatedEmail);
  const isHttps =
    request.headers.get("x-forwarded-proto") === "https" ||
    new URL(request.url).protocol === "https:";

  const response = NextResponse.json({
    ok: true,
    isDeveloper: true,
    devEmail: authenticatedEmail,
    redirectTo: "/dashboard",
  });

  response.cookies.set(DEV_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: DEV_SESSION_MAX_AGE_SECONDS,
  });

  return response;
}

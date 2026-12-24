import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  DEV_SESSION_COOKIE,
  sanitizeDevNextPath,
  verifyDevSessionToken,
} from "@/lib/dev-auth";
import {
  DEMO_SESSION_COOKIE,
  PORTAL_GATE_COOKIE,
  isPortalGateEnabled,
  sanitizeNextPath,
  verifyPortalGateToken,
} from "@/lib/portal-gate";
import {
  SB_PORTAL_SESSION_COOKIE,
  verifyUnifiedPortalToken,
} from "@/lib/portal-session-token";
import {
  getEffectiveSupabaseCredentials,
  getPublicRuntimeConfig,
} from "@/lib/runtime-config";

const PUBLIC_AUTH_PATHS = [
  "/login",
  "/lupa-kata-sandi",
  "/atur-ulang-kata-sandi",
  "/terima-undangan",
  "/akses",
  "/pemeliharaan",
];

function applySecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "SAMEORIGIN");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );
  return res;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Endpoint runtime publik non-rahasia & webhook server-to-server (diverifikasi HMAC sendiri)
  if (pathname === "/api/portal-runtime" || pathname === "/api/sync/webhook") {
    return applySecurityHeaders(NextResponse.next());
  }

  const devToken = request.cookies.get(DEV_SESSION_COOKIE)?.value;
  const devSession = await verifyDevSessionToken(devToken);
  const hasDevSession = devSession.valid;

  // 0. Rute khusus Developer (/dev, /dev/login, /api/dev/*) — terpisah dari akun demo & portal customer
  if (pathname.startsWith("/dev") || pathname.startsWith("/api/dev")) {
    if (pathname.startsWith("/api/dev/auth")) {
      return applySecurityHeaders(NextResponse.next());
    }

    if (pathname.startsWith("/api/dev/")) {
      if (!hasDevSession) {
        return applySecurityHeaders(
          NextResponse.json(
            { error: "Akses developer diperlukan. Silakan masuk di /dev/login." },
            { status: 401 }
          )
        );
      }
      return applySecurityHeaders(NextResponse.next());
    }

    if (pathname.startsWith("/dev/login")) {
      if (hasDevSession) {
        const target = sanitizeDevNextPath(request.nextUrl.searchParams.get("next"));
        return applySecurityHeaders(NextResponse.redirect(new URL(target, request.url)));
      }
      return applySecurityHeaders(NextResponse.next());
    }

    if (!hasDevSession) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/dev/login";
      const target = `${pathname}${search}`;
      loginUrl.search = target && target !== "/dev" ? `?next=${encodeURIComponent(target)}` : "";
      return applySecurityHeaders(NextResponse.redirect(loginUrl));
    }

    return applySecurityHeaders(NextResponse.next());
  }

  // 0.5 Mode Pemeliharaan Web (dapat diatur dev dari /dev; sesi dev tetap dapat meninjau portal)
  const runtimeConfig = getPublicRuntimeConfig();
  if (runtimeConfig.maintenanceMode && !hasDevSession) {
    if (pathname.startsWith("/api/")) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: runtimeConfig.maintenanceMessage },
          { status: 503 }
        )
      );
    }
    if (!pathname.startsWith("/pemeliharaan") && pathname !== "/manifest.json") {
      return applySecurityHeaders(
        NextResponse.redirect(new URL("/pemeliharaan", request.url))
      );
    }
    return applySecurityHeaders(NextResponse.next());
  }

  if (!runtimeConfig.maintenanceMode && pathname.startsWith("/pemeliharaan")) {
    return applySecurityHeaders(
      NextResponse.redirect(new URL("/dashboard", request.url))
    );
  }

  // 1. Gerbang kata sandi portal opsional (jika PORTAL_ACCESS_PASSWORD disetel)
  if (isPortalGateEnabled() && !hasDevSession) {
    const isGateExempt =
      pathname.startsWith("/akses") ||
      pathname === "/api/portal-gate" ||
      pathname === "/manifest.json";

    const gateToken = request.cookies.get(PORTAL_GATE_COOKIE)?.value;
    const hasGate = await verifyPortalGateToken(gateToken);

    if (!hasGate && !isGateExempt) {
      if (pathname.startsWith("/api/")) {
        return applySecurityHeaders(
          NextResponse.json(
            { error: "Akses portal terkunci. Masukkan kata sandi gerbang portal." },
            { status: 401 }
          )
        );
      }
      const gateUrl = request.nextUrl.clone();
      gateUrl.pathname = "/akses";
      const target = `${pathname}${search}`;
      gateUrl.search = target && target !== "/" ? `?next=${encodeURIComponent(target)}` : "";
      return applySecurityHeaders(NextResponse.redirect(gateUrl));
    }

    if (hasGate && pathname.startsWith("/akses")) {
      const safeNext = sanitizeNextPath(request.nextUrl.searchParams.get("next"), "/login");
      return applySecurityHeaders(NextResponse.redirect(new URL(safeNext, request.url)));
    }
  }

  const isPublic = PUBLIC_AUTH_PATHS.some((p) => pathname.startsWith(p));
  const { url, anonKey, hasValid, effectiveSource } = getEffectiveSupabaseCredentials();

  // 2. Mode Bridge / Lokal (session via cookie portal customer)
  if (effectiveSource !== "supabase" || !hasValid) {
    const hasPortalSession = Boolean(request.cookies.get(DEMO_SESSION_COOKIE)?.value);
    if (pathname === "/") {
      return applySecurityHeaders(
        NextResponse.redirect(
          new URL(hasPortalSession ? "/dashboard" : "/login", request.url)
        )
      );
    }
    return applySecurityHeaders(NextResponse.next());
  }

  // 3. Mode Supabase terpadu: cek sesi Supabase Auth maupun cookie portal_users terpadu
  let supabaseResponse = NextResponse.next({ request });
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const sbPortalCookie = request.cookies.get(SB_PORTAL_SESSION_COOKIE)?.value;
  const sbPortalVerified = await verifyUnifiedPortalToken(sbPortalCookie);
  const isAuthenticated = Boolean(user || sbPortalVerified.valid);

  if (!isAuthenticated && !isPublic && !pathname.startsWith("/api/")) {
    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", pathname);
    }
    return applySecurityHeaders(NextResponse.redirect(loginUrl));
  }

  if (isAuthenticated && (pathname === "/" || pathname === "/login")) {
    return applySecurityHeaders(
      NextResponse.redirect(new URL("/dashboard", request.url))
    );
  }

  return applySecurityHeaders(supabaseResponse);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|brand|manifest.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};

import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  PORTAL_GATE_COOKIE,
  isPortalGateEnabled,
  sanitizeNextPath,
  verifyPortalGateToken,
} from "@/lib/portal-gate";
import { hasSupabaseConfig } from "@/lib/supabase/client";

const PUBLIC_AUTH_PATHS = [
  "/login",
  "/lupa-kata-sandi",
  "/atur-ulang-kata-sandi",
  "/terima-undangan",
  "/akses",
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

  // 1. Gerbang kata sandi portal opsional (jika PORTAL_ACCESS_PASSWORD disetel)
  if (isPortalGateEnabled()) {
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

  // 2. Jika Supabase belum dikonfigurasi (mode interaktif lokal), izinkan navigasi klien
  if (!hasSupabaseConfig()) {
    if (pathname === "/") {
      return applySecurityHeaders(
        NextResponse.redirect(new URL("/dashboard", request.url))
      );
    }
    return applySecurityHeaders(NextResponse.next());
  }

  // 3. Mode Supabase penuh: segarkan sesi pengguna
  let supabaseResponse = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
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
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !isPublic && !pathname.startsWith("/api/")) {
    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", pathname);
    }
    return applySecurityHeaders(NextResponse.redirect(loginUrl));
  }

  if (user && (pathname === "/" || pathname === "/login")) {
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

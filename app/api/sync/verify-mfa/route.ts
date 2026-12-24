import { NextResponse } from "next/server";
import { DEMO_SESSION_COOKIE } from "@/lib/portal-gate";
import { hydrateDevRuntimeConfigFromSupabase } from "@/lib/runtime-config";
import { verifyPortalMfaViaBridge } from "@/lib/sync-bridge-server";

export async function POST(request: Request) {
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : undefined;
  const portal_user_id =
    typeof body?.portal_user_id === "string" ? body.portal_user_id.trim() : undefined;
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const current_path =
    typeof body?.current_path === "string" ? body.current_path.trim() : "/dashboard";

  if ((!email && !portal_user_id) || !code) {
    return NextResponse.json(
      { error: "Identitas akun dan kode verifikasi MFA wajib diisi." },
      { status: 400 }
    );
  }

  const res = await verifyPortalMfaViaBridge({
    email,
    portal_user_id,
    code,
    current_path,
  });
  if (!res.ok || !res.payload) {
    return NextResponse.json(
      { error: res.error ?? "Kode MFA tidak valid." },
      { status: res.status }
    );
  }

  const response = NextResponse.json({
    ok: true,
    verified: Boolean(res.payload.verified),
    method: res.payload.method ?? "totp",
    latencyMs: res.latencyMs,
  });

  if (portal_user_id) {
    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      new URL(request.url).protocol === "https:";
    response.cookies.set(DEMO_SESSION_COOKIE, portal_user_id, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 30,
    });
  }

  return response;
}

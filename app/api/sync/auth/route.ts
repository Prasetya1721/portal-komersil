import { NextResponse } from "next/server";
import { tryHandlePortalFrontDoorDevLogin } from "@/lib/dev-front-door-server";
import { DEMO_SESSION_COOKIE } from "@/lib/portal-gate";
import { hydrateDevRuntimeConfigFromSupabase } from "@/lib/runtime-config";
import { authenticatePortalViaBridge } from "@/lib/sync-bridge-server";

export async function POST(request: Request) {
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const demo = Boolean(body?.demo);

  if (!email || (!password && !demo)) {
    return NextResponse.json(
      { error: "Email dan kata sandi wajib diisi." },
      { status: 400 }
    );
  }

  if (!demo && password) {
    const devRes = await tryHandlePortalFrontDoorDevLogin(request, email, password);
    if (devRes) return devRes;
  }

  const res = await authenticatePortalViaBridge({ email, password, demo });
  if (!res.ok || !res.payload) {
    return NextResponse.json(
      { error: res.error ?? "Autentikasi Bridge gagal." },
      { status: res.status }
    );
  }

  const response = NextResponse.json({
    ok: true,
    mfaRequired: Boolean(res.payload.mfaRequired),
    user: res.payload.user,
    company: res.payload.company,
    parentCompany: res.payload.parentCompany ?? null,
    accessibleCompanyIds: res.payload.accessibleCompanyIds ?? [],
    latencyMs: res.latencyMs,
  });

  const userObj = res.payload.user as { id?: string } | undefined;
  if (!res.payload.mfaRequired && userObj?.id) {
    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      new URL(request.url).protocol === "https:";
    response.cookies.set(DEMO_SESSION_COOKIE, String(userObj.id), {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 30,
    });
  }

  return response;
}

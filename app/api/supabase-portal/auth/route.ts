import { NextResponse } from "next/server";
import { tryHandlePortalFrontDoorDevLogin } from "@/lib/dev-front-door-server";
import {
  SB_PORTAL_SESSION_COOKIE,
  SB_PORTAL_SESSION_MAX_AGE,
  createUnifiedPortalToken,
} from "@/lib/portal-session-token";
import { hydrateDevRuntimeConfigFromSupabase } from "@/lib/runtime-config";
import { authenticateUnifiedSupabasePortalUser } from "@/lib/supabase-portal-server";

export async function POST(request: Request) {
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const code = typeof body?.code === "string" ? body.code.trim() : undefined;

  if (!email || !password) {
    return NextResponse.json(
      { error: "Masukkan email dan kata sandi." },
      { status: 400 }
    );
  }

  const devRes = await tryHandlePortalFrontDoorDevLogin(request, email, password);
  if (devRes) return devRes;

  const res = await authenticateUnifiedSupabasePortalUser({ email, password, code });
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }

  if (res.mfaRequired) {
    return NextResponse.json({
      ok: true,
      mfaRequired: true,
      user: res.user,
      company: res.company,
    });
  }

  const token = await createUnifiedPortalToken(res.user.id);
  const response = NextResponse.json({
    ok: true,
    mfaRequired: false,
    user: res.user,
    company: res.company,
  });

  const isHttps =
    request.headers.get("x-forwarded-proto") === "https" ||
    new URL(request.url).protocol === "https:";

  response.cookies.set(SB_PORTAL_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: SB_PORTAL_SESSION_MAX_AGE,
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(SB_PORTAL_SESSION_COOKIE);
  return response;
}

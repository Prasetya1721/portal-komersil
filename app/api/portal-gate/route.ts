import { NextResponse } from "next/server";
import {
  PORTAL_GATE_COOKIE,
  PORTAL_GATE_MAX_AGE_SECONDS,
  createPortalGateToken,
  isPortalGateEnabled,
  verifyPortalPassword,
} from "@/lib/portal-gate";

export async function POST(request: Request) {
  if (!isPortalGateEnabled()) {
    return NextResponse.json({ ok: true });
  }

  const body = await request.json().catch(() => null);
  const password = typeof body?.password === "string" ? body.password : "";

  const valid = await verifyPortalPassword(password);
  if (!valid) {
    return NextResponse.json(
      { error: "Kata sandi gerbang portal tidak sesuai." },
      { status: 401 }
    );
  }

  const token = await createPortalGateToken();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(PORTAL_GATE_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PORTAL_GATE_MAX_AGE_SECONDS,
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(PORTAL_GATE_COOKIE);
  return response;
}

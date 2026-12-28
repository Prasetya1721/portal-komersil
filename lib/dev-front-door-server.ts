import { NextResponse } from "next/server";
import {
  DEV_SESSION_COOKIE,
  DEV_SESSION_MAX_AGE_SECONDS,
  createDevSessionToken,
  isPortalFrontDoorDevEmail,
  verifyPortalFrontDoorDevLogin,
} from "@/lib/dev-auth";
import {
  hydrateDevRuntimeConfigFromSupabase,
  readDevRuntimeConfig,
} from "@/lib/runtime-config";

/**
 * Menangani autentikasi user Developer melalui pintu depan (`/login` Portal)
 * tanpa menampilkan tautan `/dev` secara publik.
 */
export async function tryHandlePortalFrontDoorDevLogin(
  request: Request,
  email: string,
  password: string
): Promise<NextResponse | null> {
  const runtime = await hydrateDevRuntimeConfigFromSupabase().catch(() =>
    readDevRuntimeConfig()
  );

  if (!isPortalFrontDoorDevEmail(email, runtime.devUsername)) {
    return null;
  }

  const valid = await verifyPortalFrontDoorDevLogin(email, password, {
    devUsername: runtime.devUsername,
    devPasswordHash: runtime.devPasswordHash,
    devAccessKeyHash: runtime.devAccessKeyHash,
  });

  if (!valid) {
    return NextResponse.json(
      { error: "Email atau kata sandi tidak sesuai." },
      { status: 401 }
    );
  }

  const token = await createDevSessionToken(email);
  const isHttps =
    request.headers.get("x-forwarded-proto") === "https" ||
    new URL(request.url).protocol === "https:";

  const response = NextResponse.json({
    ok: true,
    isDeveloper: true,
    redirectTo: "/dev",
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

import { NextResponse } from "next/server";
import {
  DEV_SESSION_COOKIE,
  DEV_SESSION_MAX_AGE_SECONDS,
  createDevSessionToken,
  getDevUsername,
  isUsingCustomDevEnv,
  verifyDevCredentials,
} from "@/lib/dev-auth";
import { getActiveDevSession } from "@/lib/dev-session-server";
import {
  hydrateDevRuntimeConfigFromSupabase,
  readDevRuntimeConfig,
} from "@/lib/runtime-config";

const MAX_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

interface DevLockEntry {
  attempts: number;
  lockedUntilMs: number | null;
}

const devLoginAttempts = new Map<string, DevLockEntry>();

function getClientKey(request: Request, username: string): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  return `${forwarded}::${username.trim().toLowerCase()}`;
}

export async function GET() {
  const session = await getActiveDevSession();
  const runtime = await hydrateDevRuntimeConfigFromSupabase();
  return NextResponse.json({
    authenticated: session.authenticated,
    username: session.username ?? null,
    usingCustomEnv: isUsingCustomDevEnv(),
    configuredUsername: session.authenticated
      ? getDevUsername(runtime.devUsername)
      : undefined,
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (!username || !password) {
    return NextResponse.json(
      { error: "Masukkan user dev dan kata sandi." },
      { status: 400 }
    );
  }

  const key = getClientKey(request, username);
  const now = Date.now();
  const lock = devLoginAttempts.get(key);
  if (lock?.lockedUntilMs && lock.lockedUntilMs > now) {
    const mins = Math.max(1, Math.ceil((lock.lockedUntilMs - now) / 60_000));
    return NextResponse.json(
      { error: `Akses dev dikunci sementara karena percobaan gagal berulang. Coba lagi dalam ${mins} menit.` },
      { status: 429 }
    );
  }

  const runtime = await hydrateDevRuntimeConfigFromSupabase().catch(() =>
    readDevRuntimeConfig()
  );
  const valid = await verifyDevCredentials(
    username,
    password,
    runtime.devPasswordHash,
    runtime.devUsername
  );

  if (!valid) {
    const prevAttempts = lock?.lockedUntilMs && lock.lockedUntilMs <= now ? 0 : (lock?.attempts ?? 0);
    const attempts = prevAttempts + 1;
    const lockedUntilMs = attempts >= MAX_ATTEMPTS ? now + LOCK_DURATION_MS : null;
    devLoginAttempts.set(key, { attempts, lockedUntilMs });

    return NextResponse.json(
      {
        error: lockedUntilMs
          ? "Terlalu banyak percobaan gagal. Akses dev dikunci 15 menit."
          : `User atau kata sandi dev tidak sesuai. (${MAX_ATTEMPTS - attempts} percobaan tersisa)`,
      },
      { status: 401 }
    );
  }

  devLoginAttempts.delete(key);
  const token = await createDevSessionToken(username);
  const response = NextResponse.json({
    ok: true,
    username: username.toLowerCase(),
  });

  const isHttps =
    request.headers.get("x-forwarded-proto") === "https" ||
    new URL(request.url).protocol === "https:";

  response.cookies.set(DEV_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: DEV_SESSION_MAX_AGE_SECONDS,
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(DEV_SESSION_COOKIE);
  return response;
}

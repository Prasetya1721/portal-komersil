import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  DEV_SESSION_COOKIE,
  DEV_SESSION_MAX_AGE_SECONDS,
  DEV_UNLOCK_COOKIE,
  createDevSessionToken,
  getDevUsername,
  isUsingCustomDevEnv,
  verifyDevCredentials,
  verifyDevUnlockToken,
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
  if (!session.authenticated) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const runtime = await hydrateDevRuntimeConfigFromSupabase();
  return NextResponse.json({
    authenticated: true,
    username: session.username ?? null,
    usingCustomEnv: isUsingCustomDevEnv(),
    configuredUsername: getDevUsername(runtime.devUsername),
  });
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const unlockValid = await verifyDevUnlockToken(cookieStore.get(DEV_UNLOCK_COOKIE)?.value);
  const existingSession = await getActiveDevSession();

  if (!unlockValid && !existingSession.authenticated) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const accessKey = typeof body?.accessKey === "string" ? body.accessKey.trim() : "";

  if (!username || !password || !accessKey) {
    return NextResponse.json(
      { error: "Seluruh bidang autentikasi developer wajib diisi." },
      { status: 400 }
    );
  }

  const key = getClientKey(request, username);
  const now = Date.now();
  const lock = devLoginAttempts.get(key);
  if (lock?.lockedUntilMs && lock.lockedUntilMs > now) {
    const mins = Math.max(1, Math.ceil((lock.lockedUntilMs - now) / 60_000));
    return NextResponse.json(
      { error: `Akses dikunci sementara. Coba kembali dalam ${mins} menit.` },
      { status: 429 }
    );
  }

  const runtime = await hydrateDevRuntimeConfigFromSupabase().catch(() =>
    readDevRuntimeConfig()
  );
  const valid = await verifyDevCredentials(
    username,
    password,
    accessKey,
    runtime.devPasswordHash,
    runtime.devUsername,
    runtime.devAccessKeyHash
  );

  if (!valid) {
    const prevAttempts = lock?.lockedUntilMs && lock.lockedUntilMs <= now ? 0 : (lock?.attempts ?? 0);
    const attempts = prevAttempts + 1;
    const lockedUntilMs = attempts >= MAX_ATTEMPTS ? now + LOCK_DURATION_MS : null;
    devLoginAttempts.set(key, { attempts, lockedUntilMs });

    // Penundaan kecil konstan untuk memperlambat enumerasi / brute-force
    await new Promise((r) => setTimeout(r, 350));

    return NextResponse.json(
      {
        error: lockedUntilMs
          ? "Terlalu banyak percobaan gagal. Akses dikunci 15 menit."
          : "Kredensial developer tidak valid.",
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
    sameSite: "strict",
    secure: isHttps,
    path: "/",
    maxAge: DEV_SESSION_MAX_AGE_SECONDS,
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(DEV_SESSION_COOKIE);
  response.cookies.delete(DEV_UNLOCK_COOKIE);
  return response;
}

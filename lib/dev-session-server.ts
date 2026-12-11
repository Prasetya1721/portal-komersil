import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DEV_SESSION_COOKIE, verifyDevSessionToken } from "@/lib/dev-auth";

export async function getActiveDevSession(): Promise<{
  authenticated: boolean;
  username?: string;
}> {
  const cookieStore = await cookies();
  const token = cookieStore.get(DEV_SESSION_COOKIE)?.value;
  const verified = await verifyDevSessionToken(token);
  if (!verified.valid) return { authenticated: false };
  return { authenticated: true, username: verified.username };
}

export async function requireDevApiSession(): Promise<
  { ok: true; username: string } | { ok: false; response: NextResponse }
> {
  const session = await getActiveDevSession();
  if (!session.authenticated || !session.username) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Akses developer diperlukan. Silakan masuk melalui /dev/login." },
        { status: 401 }
      ),
    };
  }
  return { ok: true, username: session.username };
}

import { connection, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getActiveDevSession } from "@/lib/dev-session-server";
import {
  SB_PORTAL_SESSION_COOKIE,
  verifyUnifiedPortalToken,
} from "@/lib/portal-session-token";
import { hydrateDevRuntimeConfigFromSupabase } from "@/lib/runtime-config";
import {
  loadUnifiedSupabaseSnapshotForDeveloper,
  loadUnifiedSupabaseSnapshotForUser,
} from "@/lib/supabase-portal-server";

export async function GET() {
  await connection();
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);
  const cookieStore = await cookies();
  const token = cookieStore.get(SB_PORTAL_SESSION_COOKIE)?.value;
  const verified = await verifyUnifiedPortalToken(token);

  let result:
    | Awaited<ReturnType<typeof loadUnifiedSupabaseSnapshotForUser>>
    | Awaited<ReturnType<typeof loadUnifiedSupabaseSnapshotForDeveloper>>;

  if (verified.valid && verified.userId) {
    result = await loadUnifiedSupabaseSnapshotForUser(verified.userId);
  } else {
    const devSession = await getActiveDevSession();
    if (!devSession.authenticated) {
      return NextResponse.json({ error: "Sesi Supabase Portal tidak ditemukan." }, { status: 401 });
    }
    result = await loadUnifiedSupabaseSnapshotForDeveloper(devSession.username);
  }

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(
    {
      ok: true,
      activeUserId: result.activeUserId,
      snapshot: result.snapshot,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

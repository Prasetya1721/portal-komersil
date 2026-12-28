import { connection, NextResponse } from "next/server";
import { getActiveDevSession } from "@/lib/dev-session-server";
import {
  getPublicRuntimeConfig,
  hydrateDevRuntimeConfigFromSupabase,
} from "@/lib/runtime-config";

export async function GET() {
  await connection();
  await hydrateDevRuntimeConfigFromSupabase();
  const [config, devSession] = await Promise.all([
    Promise.resolve(getPublicRuntimeConfig()),
    getActiveDevSession(),
  ]);
  return NextResponse.json(
    {
      ...config,
      isDevSession: devSession.authenticated,
      devUsername: devSession.authenticated ? (devSession.username ?? null) : null,
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}

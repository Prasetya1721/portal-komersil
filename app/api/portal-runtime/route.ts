import { connection, NextResponse } from "next/server";
import {
  getPublicRuntimeConfig,
  hydrateDevRuntimeConfigFromSupabase,
} from "@/lib/runtime-config";

export async function GET() {
  await connection();
  await hydrateDevRuntimeConfigFromSupabase();
  const config = getPublicRuntimeConfig();
  return NextResponse.json(config, {
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

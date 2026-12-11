import { connection, NextResponse } from "next/server";
import { getPublicRuntimeConfig } from "@/lib/runtime-config";

export async function GET() {
  await connection();
  const config = getPublicRuntimeConfig();
  return NextResponse.json(config, {
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

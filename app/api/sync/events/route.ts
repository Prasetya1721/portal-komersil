import { connection } from "next/server";
import { getEffectiveBridgeCredentials } from "@/lib/runtime-config";
import {
  getRecentPortalSyncEvents,
  subscribePortalSyncEvents,
} from "@/lib/sync-events-bus";

export async function GET(request: Request) {
  await connection();
  const { databaseApiUrl, syncSecret, hasValidBridge } = getEffectiveBridgeCredentials();
  const encoder = new TextEncoder();

  let cleanupAll: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      const safeSend = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      safeSend(
        `data: ${JSON.stringify({
          id: "portal-sse-ready",
          entity: "system",
          action: "CONNECTED",
          summary: hasValidBridge
            ? `Terhubung ke Bridge ${databaseApiUrl}`
            : "Bridge SSE lokal siap",
          at: new Date().toISOString(),
        })}\n\n`
      );

      for (const recent of getRecentPortalSyncEvents().slice(0, 5).reverse()) {
        safeSend(`data: ${JSON.stringify(recent)}\n\n`);
      }

      const unsubscribeLocal = subscribePortalSyncEvents((ev) => {
        safeSend(`data: ${JSON.stringify(ev)}\n\n`);
      });

      const upstreamAbort = new AbortController();
      request.signal.addEventListener("abort", () => upstreamAbort.abort(), { once: true });

      // Sambungkan juga upstream SSE dari Web Database (https://database-bki.vercel.app/api/portal-sync/events)
      // agar realtime tetap berjalan meskipun localhost berada di balik NAT.
      if (hasValidBridge) {
        void (async () => {
          try {
            const res = await fetch(`${databaseApiUrl}/api/portal-sync/events`, {
              method: "GET",
              headers: {
                "X-BKI-Sync-Secret": syncSecret,
                Accept: "text/event-stream",
              },
              cache: "no-store",
              signal: upstreamAbort.signal,
            });
            if (!res.ok || !res.body) {
              safeSend(
                `data: ${JSON.stringify({
                  id: "upstream-error",
                  entity: "system",
                  action: "ERROR",
                  summary: `Stream Web Database mengembalikan HTTP ${res.status}`,
                  at: new Date().toISOString(),
                })}\n\n`
              );
              return;
            }

            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            while (!closed && !upstreamAbort.signal.aborted) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split("\n");
              buffer = lines.pop() ?? "";
              for (const line of lines) {
                if (line.startsWith("data:")) {
                  safeSend(`${line}\n\n`);
                }
              }
            }
          } catch {
            // Stream ditutup atau terputus; klien EventSource akan reconnect otomatis
          }
        })();
      }

      const keepalive = setInterval(() => {
        safeSend(`: ping\n\n`);
      }, 15_000);

      cleanupAll = () => {
        closed = true;
        clearInterval(keepalive);
        unsubscribeLocal();
        upstreamAbort.abort();
      };
    },
    cancel() {
      if (cleanupAll) cleanupAll();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

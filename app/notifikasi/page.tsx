"use client";

import { useEffect, useState } from "react";
import { listNotifications, type Notification } from "@/lib/store";
import { loadLocal, saveLocal } from "@/lib/local";
import { Shell } from "@/components/Shell";

export default function Notifikasi() {
  const items = listNotifications();
  const [read, setRead] = useState<Set<string>>(new Set());

  useEffect(() => {
    setRead(new Set(loadLocal().readNotif));
  }, []);

  function markRead(id: string) {
    const next = new Set(read);
    next.add(id);
    setRead(next);
    const s = loadLocal();
    s.readNotif = [...next];
    saveLocal(s);
  }

  const unread = items.filter((n) => !n.readAt && !read.has(n.id)).length;

  return (
    <Shell>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold text-navy-900">Notifikasi</h1>
        <span className="text-xs text-gray-500">{unread} belum dibaca</span>
      </div>
      <div className="bg-white border border-gray-200 rounded-lg divide-y divide-gray-200">
        {items.map((n) => {
          const isRead = !!n.readAt || read.has(n.id);
          return (
            <div key={n.id} className={`flex gap-3 px-4 py-3 ${!isRead ? "bg-brand-50" : ""}`}>
              <span className="text-lg" aria-hidden="true">
                {n.type === "reminder" ? "⏰" : n.type === "document" ? "📄" : "🔔"}
              </span>
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-900">{n.title}</p>
                {n.body && <p className="text-xs text-gray-600 mt-0.5">{n.body}</p>}
                <p className="text-xs text-gray-400 mt-1">{n.createdAt.slice(0, 16).replace("T", " ")}</p>
              </div>
              {n.link && (
                <a href={n.link} className="text-xs text-brand-700 self-center">Lihat</a>
              )}
              {!isRead && (
                <button onClick={() => markRead(n.id)} className="text-xs text-brand-700 self-center hover:underline">
                  Tandai baca
                </button>
              )}
            </div>
          );
        })}
      </div>
    </Shell>
  );
}


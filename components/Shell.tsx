"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getUser, listNotifications, type Notification } from "@/lib/store";
import { loadLocal, saveLocal } from "@/lib/local";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: "⌂" },
  { href: "/company", label: "Perusahaan", icon: "🏢" },
  { href: "/sertifikat", label: "Sertifikat", icon: "▤" },
  { href: "/dokumen", label: "Dokumen", icon: "▧" },
  { href: "/submission", label: "Submission", icon: "✎" },
  { href: "/order", label: "Order", icon: "📦" },
  { href: "/pengaturan", label: "Pengaturan", icon: "⚙" },
  { href: "/profil", label: "Profil & Keamanan", icon: "☰" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const user = getUser();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    const read = new Set(loadLocal().readNotif);
    setUnread(listNotifications().filter((n) => !n.readAt && !read.has(n.id)).length);
  }, []);
  return (
    <div className="flex flex-col min-h-screen">
      <header className="bg-navy-900 text-white sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="font-bold tracking-tight text-white">BKI</Link>
            <span className="text-xs text-white/70 border-l border-white/30 pl-3">
              Komersil · Pontianak
            </span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <Link href="/notifikasi" aria-label="Notifikasi" className="relative py-2 px-1 text-white">
              🔔
              {unread > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-red-600 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                  {unread}
                </span>
              )}
            </Link>
            <Link href="/profil" className="hidden sm:inline text-white/90 hover:text-white">{user.fullName}</Link>
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 pb-24 sm:pb-6">
        {children}
      </main>
      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-gray-200 sm:hidden z-10">
        <div className="flex justify-around">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="flex flex-col items-center py-2 px-3 text-[11px] text-gray-500 hover:text-brand-700 min-w-[64px]">
              <span className="text-lg leading-none" aria-hidden="true">{n.icon}</span>
              <span>{n.label}</span>
            </Link>
          ))}
        </div>
      </nav>
      <footer className="hidden sm:block bg-navy-900 text-white/70 text-xs py-4">
        <div className="max-w-6xl mx-auto px-4">
          Bagian dari IDSurvey dan Danantara · PT Biro Klasifikasi Indonesia (Persero)
        </div>
      </footer>
    </div>
  );
}


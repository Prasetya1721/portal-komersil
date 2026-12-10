"use client";

import { listCerts, getCompany, listNotifications } from "@/lib/store";
import { Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import Link from "next/link";
import { useEffect, useState } from "react";

export default function Dashboard() {
  const certs = listCerts();
  const company = getCompany();

  const notifications = listNotifications().slice(0, 5);
  const active = certs.filter((c) => c.status === "AKTIF").length;
  const soon = certs.filter((c) => c.status === "AKAN_JATUH_TEMPO").length;
  const expired = certs.filter((c) => c.status === "KEDALUWARSA").length;
  const renewing = certs.filter((c) => c.status === "DALAM_PERPANJANGAN").length;
  const attention = certs.filter((c) => c.status === "AKAN_JATUH_TEMPO" || c.status === "KEDALUWARSA");

  const [buckets, setBuckets] = useState<{ label: string; count: number }[]>([]);
  const [maxCount, setMaxCount] = useState(1);
  useEffect(() => {
    const now = new Date();
    const b: { label: string; count: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      b.push({ label: d.toLocaleString("id-ID", { month: "short" }), count: 0 });
    }
    certs.forEach((c) => {
      const v = new Date(c.validUntil);
      const idx = (v.getFullYear() - now.getFullYear()) * 12 + (v.getMonth() - now.getMonth());
      if (idx >= 0 && idx < 12) b[idx].count++;
    });
    setBuckets(b);
    setMaxCount(Math.max(1, ...b.map((x) => x.count)));
  }, [certs]);

  const cards = [
    { label: "Total Sertifikat Aktif", value: active, color: "text-green-700" },
    { label: "Akan Jatuh Tempo", value: soon, color: "text-yellow-700" },
    { label: "Kedaluwarsa", value: expired, color: "text-red-700" },
    { label: "Dalam Perpanjangan", value: renewing, color: "text-blue-700" },
  ];

  return (
    <Shell>
      <h1 className="text-2xl font-semibold text-navy-900 mb-1">Halo, {company.name}</h1>
      <p className="text-sm text-gray-500 mb-6">Ringkasan sertifikat BKI Komersil Anda</p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {cards.map((c) => (
          <div key={c.label} className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
            <p className="text-xs text-gray-500">{c.label}</p>
            <p className={`text-3xl font-bold mt-2 tabular-nums ${c.color}`}>{c.value}</p>
          </div>
        ))}
      </div>
      <h2 className="text-lg font-semibold text-navy-900 mb-3">Perlu Perhatian</h2>
      {attention.length === 0 ? (
        <p className="text-sm text-gray-500 bg-white border border-gray-200 rounded-lg p-4 mb-6">Tidak ada sertifikat yang perlu diperhatikan.</p>
      ) : (
        <div className="space-y-2 mb-6">
          {attention.map((c) => (
            <div key={c.id} className="bg-white border border-gray-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <StatusBadge status={c.status} />
                  <span className="text-xs text-gray-500 tabular-nums">{c.daysLeft >= 0 ? `${c.daysLeft} hari lagi` : `${Math.abs(c.daysLeft)} hari lalu`}</span>
                </div>
                <p className="font-medium text-gray-900">{c.type} · {c.number}</p>
                <p className="text-xs text-gray-500">Berlaku s.d. {c.validUntil}</p>
              </div>
              <Link href={`/submission?cert=${c.id}&number=${encodeURIComponent(c.number)}&type=${encodeURIComponent(c.type)}`} className="px-4 py-2 border border-brand-700 text-brand-700 rounded-md text-sm font-medium hover:bg-brand-50 min-h-[44px] inline-flex items-center">Ajukan Perpanjangan</Link>
            </div>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <section className="bg-white border border-gray-200 rounded-lg p-6">
          <h2 className="text-lg font-semibold text-navy-900 mb-3">Jatuh Tempo 12 Bulan</h2>
          <div className="flex items-end gap-2 h-40">
            {buckets.map((b, i) => (
              <div key={i} className="flex-1 flex flex-col items-center justify-end gap-1">
                <div className="w-full bg-brand-500 rounded-t" style={{ height: `${(b.count / maxCount) * 100}%`, minHeight: b.count ? 4 : 0 }} title={`${b.label}: ${b.count}`} />
                <span className="text-[10px] text-gray-500">{b.label}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="bg-white border border-gray-200 rounded-lg p-6">
          <h2 className="text-lg font-semibold text-navy-900 mb-3">Notifikasi Terbaru</h2>
          <div className="divide-y divide-gray-200">
            {notifications.length === 0 ? <p className="text-sm text-gray-500 py-4">Belum ada notifikasi.</p> : notifications.map((n) => (
              <div key={n.id} className="py-3">
                <p className="text-sm font-medium text-gray-900">{n.title}</p>
                {n.body && <p className="text-xs text-gray-600 mt-0.5">{n.body}</p>}
              </div>
            ))}
          </div>
          <Link href="/notifikasi" className="text-xs text-brand-700 mt-2 inline-block">Lihat semua →</Link>
        </section>
      </div>
      <h2 className="text-lg font-semibold text-navy-900 mb-3">Sertifikat Terbaru</h2>
      <div className="bg-white border border-gray-200 rounded-lg divide-y divide-gray-200">
        {certs.slice(0, 5).map((c) => (
          <Link key={c.id} href={`/sertifikat/${c.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-brand-50">
            <div>
              <p className="text-sm font-medium text-gray-900">{c.number}</p>
              <p className="text-xs text-gray-500">{c.type} · {c.object}</p>
            </div>
            <StatusBadge status={c.status} />
          </Link>
        ))}
      </div>
    </Shell>
  );
}

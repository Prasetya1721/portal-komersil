"use client";

import { getCompany } from "@/lib/store";
import { Shell } from "@/components/Shell";
import { useState } from "react";

export default function Pengaturan() {
  const company = getCompany();
  const [connected, setConnected] = useState(true);
  return (
    <Shell>
      <h1 className="text-xl font-semibold text-navy-900 mb-4">Pengaturan</h1>
      <section className="bg-white border border-gray-200 rounded-lg p-6 max-w-2xl space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-navy-900 mb-2">Profil Perusahaan</h2>
          <p className="text-sm text-gray-700">{company.name}</p>
          <p className="text-xs text-gray-500">{company.address || "-"}</p>
        </div>
        <div className="border-t border-gray-200 pt-4">
          <h2 className="text-sm font-semibold text-navy-900 mb-2">Penyambung Portal ↔ Internal</h2>
          <p className="text-xs text-gray-500 mb-3">Status koneksi realtime ke backend bersama.</p>
          <div className="flex items-center gap-3">
            <span className={`w-2 h-2 rounded-full ${connected ? "bg-green-500" : "bg-red-500"}`} />
            <span className="text-sm">{connected ? "Live — tersambung" : "Menyambung ulang…"}</span>
            <button onClick={() => setConnected((v) => !v)} className="ml-auto text-xs text-brand-700 hover:underline">Toggle demo</button>
          </div>
        </div>
      </section>
    </Shell>
  );
}

"use client";

import { useMemo, useState } from "react";
import { listCerts } from "@/lib/store";
import { Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import Link from "next/link";

const STATUSES = ["ALL", "AKTIF", "AKAN_JATUH_TEMPO", "KEDALUWARSA", "DALAM_PERPANJANGAN", "DIPERPANJANG", "DICABUT"] as const;

function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function SertifikatList() {
  const certs = listCerts();
  const types = Array.from(new Set(certs.map((c) => c.type))).sort();
  const [q, setQ] = useState("");
  const [type, setType] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [sort, setSort] = useState<"nearest" | "latest" | "number">("nearest");

  const filtered = useMemo(() => {
    let list = certs;
    if (q.trim()) {
      const needle = q.toLowerCase();
      list = list.filter(
        (c) =>
          c.number.toLowerCase().includes(needle) ||
          (c.object ?? "").toLowerCase().includes(needle) ||
          c.type.toLowerCase().includes(needle)
      );
    }
    if (type !== "ALL") list = list.filter((c) => c.type === type);
    if (status !== "ALL") list = list.filter((c) => c.status === status);
    const sorted = [...list].sort((a, b) => {
      if (sort === "nearest") return new Date(a.validUntil).getTime() - new Date(b.validUntil).getTime();
      if (sort === "latest") return new Date(b.validUntil).getTime() - new Date(a.validUntil).getTime();
      return a.number.localeCompare(b.number);
    });
    return sorted;
  }, [certs, q, type, status, sort]);

  return (
    <Shell>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <h1 className="text-xl font-semibold text-navy-900">My Sertifikat</h1>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500">{filtered.length} dari {certs.length}</span>
          <button
            onClick={() =>
              downloadCsv("sertifikat.csv", [
                ["Jenis", "Nomor", "Objek", "Lokasi", "Berlaku s.d.", "Status"],
                ...filtered.map((c) => [c.type, c.number, c.object ?? "", c.location ?? "", c.validUntil, c.status]),
              ])
            }
            className="px-3 py-2 border border-gray-300 rounded-md text-sm hover:bg-gray-50"
          >
            Ekspor CSV
          </button>
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-3 mb-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari nomor / objek / jenis"
          className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 outline-none"
        />
        <select value={type} onChange={(e) => setType(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2 text-sm">
          <option value="ALL">Semua jenis</option>
          {types.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2 text-sm">
          {STATUSES.map((s) => <option key={s} value={s}>{s === "ALL" ? "Semua status" : s}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as "nearest" | "latest" | "number")} className="border border-gray-300 rounded-md px-3 py-2 text-sm">
          <option value="nearest">Jatuh tempo terdekat</option>
          <option value="latest">Jatuh tempo terjauh</option>
          <option value="number">Nomor A–Z</option>
        </select>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="text-left px-4 py-3">Jenis</th>
                <th className="text-left px-4 py-3">Nomor</th>
                <th className="text-left px-4 py-3 hidden sm:table-cell">Objek / Lokasi</th>
                <th className="text-left px-4 py-3 hidden md:table-cell">Berlaku s.d.</th>
                <th className="text-left px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filtered.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-500">Tidak ada sertifikat yang cocok.</td></tr>
              )}
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-brand-50">
                  <td className="px-4 py-3 font-medium">{c.type}</td>
                  <td className="px-4 py-3">
                    <Link href={`/sertifikat/${c.id}`} className="text-brand-700 hover:underline">
                      {c.number}
                    </Link>
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell text-gray-600">
                    {c.object} · {c.location}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell tabular-nums">{c.validUntil}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={c.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Shell>
  );
}


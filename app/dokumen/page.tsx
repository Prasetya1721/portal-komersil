"use client";

import { useMemo, useState } from "react";
import { listDocs } from "@/lib/store";
import { Shell } from "@/components/Shell";

function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function DokumenPage() {
  const docs = listDocs();
  const [q, setQ] = useState("");
  const filtered = useMemo(
    () => docs.filter((d) => d.fileName.toLowerCase().includes(q.toLowerCase())),
    [docs, q]
  );

  return (
    <Shell>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <h1 className="text-xl font-semibold text-navy-900">My Dokumen</h1>
        <div className="flex gap-2">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama file" className="border border-gray-300 rounded-md px-3 py-2 text-sm" />
          <button
            onClick={() => downloadCsv("dokumen.csv", [["Nama file", "Ukuran KB", "Tanggal"], ...filtered.map((d) => [d.fileName, (d.size / 1024).toFixed(0), d.createdAt.slice(0, 10)])])}
            className="px-3 py-2 border border-gray-300 rounded-md text-sm hover:bg-gray-50"
          >
            Ekspor CSV
          </button>
        </div>
      </div>
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="text-left px-4 py-3">Nama file</th>
              <th className="text-left px-4 py-3 hidden sm:table-cell">Ukuran</th>
              <th className="text-left px-4 py-3 hidden md:table-cell">Tanggal</th>
              <th className="text-right px-4 py-3">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {filtered.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-gray-500">Tidak ada dokumen.</td></tr>}
            {filtered.map((d) => (
              <tr key={d.id} className="hover:bg-brand-50">
                <td className="px-4 py-3 font-medium">{d.fileName}</td>
                <td className="px-4 py-3 hidden sm:table-cell text-gray-600">{(d.size / 1024).toFixed(0)} KB</td>
                <td className="px-4 py-3 hidden md:table-cell text-gray-600">{d.createdAt.slice(0, 10)}</td>
                <td className="px-4 py-3 text-right">
                  <button className="text-brand-700 hover:underline text-sm">Unduh</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}


"use client";

import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { loadLocal, type Order } from "@/lib/local";

const LABEL: Record<string, string> = {
  DITERIMA: "Diterima",
  PENJADWALAN: "Penjadwalan",
  PEMERIKSAAN: "Pemeriksaan",
  PENERBITAN_SERTIFIKAT: "Penerbitan Sertifikat",
};

export default function MyOrder() {
  const [orders, setOrders] = useState<Order[]>([]);
  useEffect(() => setOrders(loadLocal().orders), []);

  return (
    <Shell>
      <h1 className="text-xl font-semibold text-navy-900 mb-4">My Order</h1>
      <div className="space-y-3">
        {orders.map((o) => (
          <section key={o.id} className="bg-white border border-gray-200 rounded-lg p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
              <div>
                <h2 className="text-base font-semibold text-navy-900">{o.number}</h2>
                <p className="text-xs text-gray-500">{o.type} · {o.object}</p>
              </div>
              <span className="self-start text-xs px-2 py-1 rounded-full bg-brand-50 text-brand-700">
                {LABEL[o.status] ?? o.status}
              </span>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm mb-4">
              <div><dt className="text-gray-500 inline">Jadwal: </dt><dd className="inline font-medium">{o.schedule}</dd></div>
              <div><dt className="text-gray-500 inline">Petugas: </dt><dd className="inline font-medium">{o.officer}</dd></div>
              <div><dt className="text-gray-500 inline">Ref. Submission: </dt><dd className="inline font-medium">{o.submissionId}</dd></div>
            </dl>
            <ol className="relative border-l border-gray-200 ml-3 space-y-3">
              {o.history.map((h, i) => (
                <li key={`${h.status}-${i}`} className="ml-4">
                  <span className="absolute -left-1.5 mt-1.5 w-3 h-3 rounded-full bg-brand-600" />
                  <p className="text-sm font-medium text-gray-900">{LABEL[h.status] ?? h.status}</p>
                  <p className="text-xs text-gray-500 tabular-nums">{h.at.slice(0, 16).replace("T", " ")}</p>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </Shell>
  );
}

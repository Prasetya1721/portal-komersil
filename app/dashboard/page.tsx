import { listCerts, getCompany } from "@/lib/store";
import { Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import Link from "next/link";

export default function Dashboard() {
  const certs = listCerts();
  const company = getCompany();
  const active = certs.filter((c) => c.status === "AKTIF").length;
  const soon = certs.filter((c) => c.status === "AKAN_JATUH_TEMPO").length;
  const expired = certs.filter((c) => c.status === "KEDALUWARSA").length;
  const renewing = certs.filter((c) => c.status === "DALAM_PERPANJANGAN").length;
  const attention = certs.filter(
    (c) => c.status === "AKAN_JATUH_TEMPO" || c.status === "KEDALUWARSA"
  );

  const cards = [
    { label: "Total Sertifikat Aktif", value: active, color: "text-green-700" },
    { label: "Akan Jatuh Tempo", value: soon, color: "text-yellow-700" },
    { label: "Kedaluwarsa", value: expired, color: "text-red-700" },
    { label: "Dalam Perpanjangan", value: renewing, color: "text-blue-700" },
  ];

  return (
    <Shell>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-navy-900">Halo, {company.name}</h1>
          <p className="text-sm text-gray-500">Ringkasan sertifikat BKI Komersil Anda</p>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1 text-xs text-gray-500">
          <span className="w-2 h-2 rounded-full bg-green-500" /> Demo
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {cards.map((c) => (
          <div key={c.label} className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
            <p className="text-xs text-gray-500">{c.label}</p>
            <p className={`text-3xl font-bold mt-2 tabular-nums ${c.color}`}>{c.value}</p>
          </div>
        ))}
      </div>

      <section className="mb-6">
        <h2 className="text-lg font-semibold text-navy-900 mb-3">Perlu Perhatian</h2>
        {attention.length === 0 ? (
          <p className="text-sm text-gray-500 bg-white border rounded-lg p-4">
            Tidak ada sertifikat yang perlu diperhatikan.
          </p>
        ) : (
          <div className="space-y-2">
            {attention.map((c) => (
              <div key={c.id} className="bg-white border border-gray-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <StatusBadge status={c.status} />
                    <span className="text-xs text-gray-500 tabular-nums">
                      {c.daysLeft >= 0 ? `${c.daysLeft} hari lagi` : `${Math.abs(c.daysLeft)} hari lalu`}
                    </span>
                  </div>
                  <p className="font-medium text-gray-900">{c.type} · {c.number}</p>
                  <p className="text-xs text-gray-500">Berlaku s.d. {c.validUntil}</p>
                </div>
                <Link href={`/submission?cert=${c.id}&number=${encodeURIComponent(c.number)}&type=${encodeURIComponent(c.type)}`} className="px-4 py-2 border border-brand-700 text-brand-700 rounded-md text-sm font-medium hover:bg-brand-50 min-h-[44px] inline-flex items-center">
                  Ajukan Perpanjangan
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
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
      </section>
    </Shell>
  );
}


import { getCert, listDocs } from "@/lib/store";
import { Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import Link from "next/link";

export const instant = false;

export default async function SertifikatDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const cert = getCert(id);
  if (!cert) {
    return (
      <Shell>
        <p className="text-gray-500">Sertifikat tidak ditemukan.</p>
      </Shell>
    );
  }
  const docs = listDocs().filter((d) => d.certId === id);
  const timeline = [
    { label: "Terbit", at: cert.issueDate, done: true },
    { label: "Aktif", at: cert.issueDate, done: cert.status !== "KEDALUWARSA" },
    { label: cert.status === "KEDALUWARSA" ? "Kedaluwarsa" : "Berlaku s.d.", at: cert.validUntil, done: true },
  ];
  return (
    <Shell>
      <div className="mb-4">
        <Link href="/sertifikat" className="text-sm text-brand-700">← Kembali</Link>
      </div>
      <div className="bg-white border border-gray-200 rounded-lg p-6 mb-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h1 className="text-xl font-semibold text-navy-900">{cert.type} · {cert.number}</h1>
            <p className="text-sm text-gray-500">{cert.object} · {cert.location}</p>
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge status={cert.status} />
            <Link
              href={`/submission?cert=${cert.id}&number=${encodeURIComponent(cert.number)}&type=${encodeURIComponent(cert.type)}`}
              className="px-4 py-2 bg-brand-700 text-white rounded-md text-sm hover:bg-brand-600"
            >
              Ajukan Perpanjangan
            </Link>
          </div>
        </div>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div><dt className="text-gray-500">Tanggal terbit</dt><dd className="font-medium text-gray-900">{cert.issueDate}</dd></div>
          <div><dt className="text-gray-500">Berlaku sampai</dt><dd className="font-medium text-gray-900">{cert.validUntil}</dd></div>
          <div><dt className="text-gray-500">Sisa hari</dt><dd className="font-medium text-gray-900 tabular-nums">{cert.daysLeft}</dd></div>
          <div><dt className="text-gray-500">Sumber</dt><dd className="font-medium text-gray-900">{cert.source}</dd></div>
        </dl>
      </div>

      <section className="bg-white border border-gray-200 rounded-lg p-6 mb-4">
        <h2 className="text-lg font-semibold text-navy-900 mb-3">Timeline</h2>
        <ol className="relative border-l border-gray-200 ml-3 space-y-4">
          {timeline.map((t) => (
            <li key={t.label} className="ml-4">
              <span className={`absolute -left-1.5 mt-1.5 w-3 h-3 rounded-full ${t.done ? "bg-brand-600" : "bg-gray-300"}`} />
              <p className="text-sm font-medium text-gray-900">{t.label}</p>
              <p className="text-xs text-gray-500 tabular-nums">{t.at}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-white border border-gray-200 rounded-lg p-6">
        <h2 className="text-lg font-semibold text-navy-900 mb-3">Dokumen terkait</h2>
        {docs.length === 0 ? (
          <p className="text-sm text-gray-500">Belum ada dokumen yang ditampilkan di portal.</p>
        ) : (
          <ul className="divide-y divide-gray-200">
            {docs.map((d) => (
              <li key={d.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-medium text-gray-900">{d.fileName}</p>
                  <p className="text-xs text-gray-500">{(d.size / 1024).toFixed(0)} KB</p>
                </div>
                <button className="text-sm text-brand-700 hover:underline">Unduh</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Shell>
  );
}



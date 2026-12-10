"use client";
import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Shell } from "@/components/Shell";
import { loadLocal, saveLocal, type Submission, type SubmissionStatus } from "@/lib/local";

const STATUS_LABEL: Record<SubmissionStatus, string> = {
  DRAFT: "Draf",
  DIKIRIM: "Dikirim",
  SEDANG_DITINJAU: "Sedang Ditinjau",
  PERLU_PERBAIKAN: "Perlu Perbaikan",
  DITERIMA: "Diterima",
  DITOLAK: "Ditolak",
};

const TYPES = ["K3", "Penangkal Petir", "Listrik", "Elevator", "Lainnya"];

function emptyForm(certNumber: string | null) {
  return {
    certId: null as string | null,
    certNumber,
    type: "K3",
    requestType: (certNumber ? "PERPANJANGAN" : "BARU") as "BARU" | "PERPANJANGAN",
    object: "",
    location: "",
    contact: "",
    schedule: "",
    notes: "",
    files: [] as string[],
  };
}


function SubmissionContent() {
  const params = useSearchParams();
  const certId = params.get("cert");
  const certNumber = params.get("number");
  const certType = params.get("type");

  const [list, setList] = useState<Submission[]>([]);
  const [form, setForm] = useState(() => {
    const f = emptyForm(certNumber);
    if (certType) f.type = certType;
    return f;
  });
  const [saved, setSaved] = useState("");

  useEffect(() => {
    setList(loadLocal().submissions);
    if (certNumber) {
      setForm((f) => ({ ...f, certId, certNumber, type: certType || f.type, requestType: "PERPANJANGAN" }));
    }
  }, [certId, certNumber, certType]);

  function update(key: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function persist(next: Submission[]) {
    const s = loadLocal();
    s.submissions = next;
    saveLocal(s);
    setList(next);
  }

  function saveDraft() {
    const id = `sub-draft-${Date.now()}`;
    persist([{ ...form, id, status: "DRAFT", createdAt: new Date().toISOString() }, ...list]);
    setSaved(`Draf tersimpan: ${id}`);
  }

  function send() {
    if (!form.object.trim() || !form.location.trim()) {
      setSaved("Objek dan lokasi wajib diisi.");
      return;
    }
    const sub: Submission = {
      ...form,
      id: `SUB-2026-${String(Date.now()).slice(-6)}`,
      status: "DIKIRIM",
      createdAt: new Date().toISOString(),
    };
    persist([sub, ...list]);
    setForm(emptyForm(null));
    setSaved(`Submission dikirim: ${sub.id}`);
  }

  const field = "w-full border border-gray-300 rounded-md px-3 py-2 text-sm";
  return (
    <Shell>
      <h1 className="text-xl font-semibold text-navy-900 mb-4">Submission</h1>
      <section className="bg-white border border-gray-200 rounded-lg p-6 mb-6">
        <h2 className="text-base font-semibold text-navy-900 mb-4">
          {certNumber ? `Perpanjangan ${certNumber}` : "Pengajuan Baru"}
        </h2>
        {saved && <p className="text-sm text-green-700 mb-3">{saved}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="text-sm">
            <span className="block text-gray-700 mb-1">Jenis sertifikasi</span>
            <select value={form.type} onChange={(e) => update("type", e.target.value)} className={field}>
              {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="text-sm">
            <span className="block text-gray-700 mb-1">Tipe pengajuan</span>
            <select value={form.requestType} onChange={(e) => update("requestType", e.target.value)} className={field} disabled={!!certNumber}>
              <option value="BARU">Pengajuan Baru</option>
              <option value="PERPANJANGAN">Perpanjangan</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="block text-gray-700 mb-1">Objek / instalasi</span>
            <input value={form.object} onChange={(e) => update("object", e.target.value)} className={field} />
          </label>
          <label className="text-sm">
            <span className="block text-gray-700 mb-1">Lokasi</span>
            <input value={form.location} onChange={(e) => update("location", e.target.value)} className={field} />
          </label>
          <label className="text-sm">
            <span className="block text-gray-700 mb-1">Kontak lapangan</span>
            <input value={form.contact} onChange={(e) => update("contact", e.target.value)} className={field} />
          </label>
          <label className="text-sm">
            <span className="block text-gray-700 mb-1">Jadwal diinginkan</span>
            <input type="date" value={form.schedule} onChange={(e) => update("schedule", e.target.value)} className={field} />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="block text-gray-700 mb-1">Catatan</span>
            <textarea value={form.notes} onChange={(e) => update("notes", e.target.value)} rows={2} className={field} />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="block text-gray-700 mb-1">Dokumen (nama file)</span>
            <input type="file" multiple onChange={(e) => setForm((f) => ({ ...f, files: Array.from(e.target.files ?? []).map((x) => x.name) }))} className="w-full text-xs text-gray-600" />
            {form.files.length > 0 && <span className="text-xs text-gray-500">{form.files.join(", ")}</span>}
          </label>
        </div>
        <div className="flex gap-2 mt-5">
          <button onClick={saveDraft} className="px-4 py-2 border border-gray-300 rounded-md text-sm hover:bg-gray-50">Simpan Draf</button>
          <button onClick={send} className="px-4 py-2 bg-brand-700 text-white rounded-md text-sm hover:bg-brand-600">Kirim Submission</button>
        </div>
      </section>
      <section>
        <h2 className="text-base font-semibold text-navy-900 mb-3">Riwayat Submission</h2>
        <div className="bg-white border border-gray-200 rounded-lg divide-y divide-gray-200">
          {list.length === 0 && <p className="px-4 py-4 text-sm text-gray-500">Belum ada submission.</p>}
          {list.map((s) => (
            <div key={s.id} className="flex items-center justify-between px-4 py-3">
              <div>
                <p className="text-sm font-medium">{s.id} · {s.type}</p>
                <p className="text-xs text-gray-500">{s.object || "-"} · {s.createdAt.slice(0, 10)}</p>
              </div>
              <span className="text-xs px-2 py-1 rounded-full bg-gray-100 text-gray-700">{STATUS_LABEL[s.status]}</span>
            </div>
          ))}
        </div>
      </section>
    </Shell>
  );
}

export default function Submission() {
  return (
    <Suspense fallback={<Shell><p className="text-sm text-gray-500">Memuat...</p></Shell>}>
      <SubmissionContent />
    </Suspense>
  );
}

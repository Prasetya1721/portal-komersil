"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Calendar,
  Check,
  ClipboardList,
  Eye,
  FileUp,
  Mail,
  Phone,
  ReceiptText,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Textarea } from "@/components/ui/Input";
import { OrderStatusBadge, PoStatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  DocumentPreviewDialog,
  type PreviewDocumentState,
} from "@/components/portal/DocumentPreviewDialog";
import { usePortal } from "@/lib/portal-context";
import { cn, formatDateId, formatDateTimeWib, formatFileSize } from "@/lib/utils";
import type { Order, OrderStatus } from "@/types/database";

const ORDER_STAGES: Array<{ key: OrderStatus; label: string }> = [
  { key: "DITERIMA", label: "Order Diterima" },
  { key: "PENJADWALAN", label: "Penjadwalan" },
  { key: "PEMERIKSAAN", label: "Pemeriksaan / Inspeksi" },
  { key: "PENERBITAN", label: "Penerbitan Sertifikat" },
  { key: "SELESAI", label: "Selesai" },
];

export default function MyOrderPage() {
  const {
    currentUser,
    company,
    isParentCompany,
    getCompanyName,
    todayWib,
    orders,
    orderHistory,
    submissions,
    documents,
    certificates,
    flashedIds,
    isSupabaseMode,
    getCertificateType,
    submitOrderPo,
    createSignedDocumentUrl,
    simulateAdvanceActiveOrder,
  } = usePortal();

  const isViewer = currentUser?.role === "company_viewer";
  const [statusFilter, setStatusFilter] = useState("");
  const [poDialogOrder, setPoDialogOrder] = useState<Order | null>(null);
  const [poNumber, setPoNumber] = useState("");
  const [poDate, setPoDate] = useState("");
  const [poAmount, setPoAmount] = useState("");
  const [poFile, setPoFile] = useState<File | null>(null);
  const [poNote, setPoNote] = useState("");
  const [poError, setPoError] = useState("");
  const [poSubmitting, setPoSubmitting] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<PreviewDocumentState | null>(null);

  function openPoModal(ord: Order) {
    const sub = submissions.find((s) => s.id === ord.submission_id);
    setPoDialogOrder(ord);
    setPoNumber(ord.po_number ?? sub?.po_number ?? sub?.form_data?.nomor_po ?? "");
    setPoDate(ord.po_date ?? sub?.po_date ?? sub?.form_data?.tanggal_po ?? todayWib);
    setPoAmount(ord.po_amount ?? "");
    setPoFile(null);
    setPoNote("");
    setPoError("");
  }

  async function handleSubmitPo(e: React.FormEvent) {
    e.preventDefault();
    if (!poDialogOrder) return;
    setPoError("");
    setPoSubmitting(true);
    const res = await submitOrderPo({
      orderId: poDialogOrder.id,
      poNumber,
      poDate,
      poAmount,
      file: poFile,
      note: poNote,
    });
    setPoSubmitting(false);
    if (!res.ok) {
      setPoError(res.error ?? "Gagal mengirim Purchase Order.");
      return;
    }
    setPoDialogOrder(null);
  }

  async function handlePreviewPoDoc(docId: string) {
    const res = await createSignedDocumentUrl(docId);
    if (res.ok && res.data) {
      setPreviewDoc(res.data);
    }
  }

  const filtered = useMemo(
    () => orders.filter((o) => (statusFilter ? o.status === statusFilter : true)),
    [orders, statusFilter]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">My Order</h1>
          <p className="mt-0.5 text-xs sm:text-sm text-gray-500">
            Pantau jadwal kunjungan inspektur, tahapan pemeriksaan lapangan, hingga penerbitan
            sertifikat baru secara realtime.
          </p>
        </div>

        <select
          aria-label="Filter status order"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-[38px] rounded-[var(--radius-md)] border border-gray-300 bg-white px-3 text-xs font-medium text-gray-800"
        >
          <option value="">Semua Status Order</option>
          {ORDER_STAGES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
          <option value="DIBATALKAN">Dibatalkan</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ClipboardList size={24} />}
          title="Belum ada order aktif"
          description="Pengajuan (Submission) yang telah disetujui oleh staf BKI Komersil akan otomatis muncul sebagai Order di halaman ini."
          action={
            <Link href="/submission">
              <Button variant="primary" size="sm">
                Lihat Submission
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          {filtered.map((ord) => {
            const ct = getCertificateType(ord.certificate_type_id);
            const sub = submissions.find((s) => s.id === ord.submission_id);
            const history = orderHistory.filter((h) => h.order_id === ord.id);
            const resultingCert = ord.resulting_certificate_id
              ? certificates.find((c) => c.id === ord.resulting_certificate_id)
              : undefined;
            const resolvedPoNumber =
              ord.po_number ?? sub?.po_number ?? sub?.form_data?.nomor_po ?? null;
            const resolvedPoDate =
              ord.po_date ?? sub?.po_date ?? sub?.form_data?.tanggal_po ?? null;
            const poDoc = documents.find(
              (d) =>
                (ord.po_document_id && d.id === ord.po_document_id) ||
                ((d.order_id === ord.id || d.submission_id === ord.submission_id) &&
                  (d.category === "PO" ||
                    d.document_key === "dokumen_po" ||
                    /po|purchase/i.test(d.file_name)))
            );
            const resolvedPoStatus =
              ord.po_status ??
              (ord.status !== "DITERIMA"
                ? "PO_TERVERIFIKASI"
                : resolvedPoNumber || poDoc
                  ? "PO_DIKIRIM"
                  : "MENUNGGU_PO");
            const stageIdx = ORDER_STAGES.findIndex((s) => s.key === ord.status);

            const pipelineStages = [
              {
                key: "PERMINTAAN",
                label: "Permintaan Disetujui",
                completed: true,
                current: false,
              },
              {
                key: "PO",
                label: "Konfirmasi PO",
                completed:
                  resolvedPoStatus === "PO_TERVERIFIKASI" ||
                  resolvedPoStatus === "TANPA_PO" ||
                  ord.status !== "DITERIMA",
                current: ord.status === "DITERIMA",
              },
              ...ORDER_STAGES.slice(1).map((st, offset) => {
                const realIdx = offset + 1;
                return {
                  key: st.key,
                  label: st.label,
                  completed: stageIdx > realIdx || ord.status === "SELESAI",
                  current: stageIdx === realIdx && ord.status !== "SELESAI",
                };
              }),
            ];

            return (
              <Card
                key={ord.id}
                className={cn(flashedIds[ord.id] && "realtime-flash")}
              >
                <CardHeader>
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums text-base font-bold text-gray-900">
                        {ord.number ?? ord.id}
                      </span>
                      <OrderStatusBadge status={ord.status} />
                      <PoStatusBadge status={resolvedPoStatus} />
                      {isParentCompany && (
                        <span className="rounded bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-[var(--primary)]">
                          {getCompanyName(ord.company_id)}
                        </span>
                      )}
                      {sub?.number && (
                        <span className="tabular-nums text-xs text-gray-500">
                          dari {sub.number}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-[var(--primary)]">
                      {ct?.name ?? "Sertifikasi Komersil"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isViewer &&
                      ord.status !== "SELESAI" &&
                      ord.status !== "DIBATALKAN" &&
                      resolvedPoStatus !== "PO_TERVERIFIKASI" &&
                      resolvedPoStatus !== "TANPA_PO" && (
                        <Button
                          variant={
                            resolvedPoStatus === "MENUNGGU_PO" ||
                            resolvedPoStatus === "PO_DITOLAK"
                              ? "primary"
                              : "secondary"
                          }
                          size="sm"
                          leftIcon={<ReceiptText size={14} />}
                          onClick={() => openPoModal(ord)}
                        >
                          {resolvedPoStatus === "PO_DITOLAK"
                            ? "Revisi & Kirim Ulang PO"
                            : resolvedPoNumber
                              ? "Perbarui PO"
                              : "Kirim / Unggah PO"}
                        </Button>
                      )}
                    {!isSupabaseMode &&
                      ord.status !== "SELESAI" &&
                      ord.status !== "DIBATALKAN" && (
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={<Sparkles size={14} />}
                          onClick={() => simulateAdvanceActiveOrder(ord.id)}
                        >
                          Simulasi Tahap Berikutnya
                        </Button>
                      )}
                    {resultingCert && (
                      <Link href={`/sertifikat/${resultingCert.id}`}>
                        <Button
                          variant="primary"
                          size="sm"
                          rightIcon={<ArrowUpRight size={14} />}
                        >
                          Buka Sertifikat Baru ({resultingCert.certificate_number})
                        </Button>
                      </Link>
                    )}
                  </div>
                </CardHeader>

                <CardBody className="space-y-6">
                  {/* Progres Jalur End-to-End: Permintaan -> PO -> Order -> Sertifikat */}
                  {ord.status !== "DIBATALKAN" && (
                    <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                      {pipelineStages.map((st, idx) => {
                        const completed = st.completed;
                        const current = st.current;
                        return (
                          <li
                            key={st.key}
                            className={cn(
                              "flex items-center gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-xs",
                              completed
                                ? "border-emerald-200 bg-[var(--success-bg)]/60 text-[var(--success)] font-semibold"
                                : current
                                ? "border-[var(--primary)] bg-[var(--brand-blue-50)] text-[var(--primary)] font-semibold"
                                : "border-gray-200 bg-gray-50 text-gray-500"
                            )}
                          >
                            <span
                              className={cn(
                                "tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                                completed
                                  ? "bg-[var(--success)] text-white"
                                  : current
                                  ? "bg-[var(--primary)] text-white"
                                  : "bg-gray-200 text-gray-600"
                              )}
                            >
                              {completed ? <Check size={12} /> : idx + 1}
                            </span>
                            <span className="truncate">{st.label}</span>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {/* Informasi Purchase Order (PO) */}
                  <div
                    className={cn(
                      "flex flex-col gap-3 rounded-[var(--radius-md)] border p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between",
                      resolvedPoStatus === "PO_DITOLAK"
                        ? "border-red-300 bg-[var(--danger-bg)]/60"
                        : resolvedPoStatus === "MENUNGGU_PO"
                          ? "border-amber-300 bg-[var(--warning-bg)]/60"
                          : "border-gray-200 bg-white"
                    )}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <ReceiptText size={14} className="text-[var(--primary)]" />
                        <span className="font-semibold text-gray-900">Purchase Order (PO)</span>
                        <PoStatusBadge status={resolvedPoStatus} />
                      </div>
                      <p className="tabular-nums text-gray-700">
                        Nomor PO: <strong>{resolvedPoNumber ?? "Belum diisi"}</strong>
                        {resolvedPoDate ? ` · Tanggal ${formatDateId(resolvedPoDate)}` : ""}
                        {ord.po_amount ? ` · Nilai ${ord.po_amount}` : ""}
                        {poDoc ? ` · Lampiran: ${poDoc.file_name}` : ""}
                      </p>
                      {ord.po_notes && (
                        <p className="text-gray-600">Catatan PO: {ord.po_notes}</p>
                      )}
                      {resolvedPoStatus === "MENUNGGU_PO" && (
                        <p className="text-[var(--warning)]">
                          Pengajuan telah disetujui menjadi Order. Silakan kirim nomor dan dokumen PO agar penjadwalan inspeksi dapat diproses.
                        </p>
                      )}
                      {resolvedPoStatus === "PO_DITOLAK" && (
                        <p className="text-[var(--danger)]">
                          PO sebelumnya memerlukan revisi. Silakan periksa catatan dan kirim ulang PO yang diperbarui.
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {poDoc && (
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={<Eye size={14} />}
                          onClick={() => void handlePreviewPoDoc(poDoc.id)}
                        >
                          Pratinjau PO
                        </Button>
                      )}
                      {!isViewer &&
                        ord.status !== "SELESAI" &&
                        ord.status !== "DIBATALKAN" &&
                        resolvedPoStatus !== "PO_TERVERIFIKASI" &&
                        resolvedPoStatus !== "TANPA_PO" && (
                          <Button
                            variant={
                              resolvedPoStatus === "MENUNGGU_PO" ||
                              resolvedPoStatus === "PO_DITOLAK"
                                ? "primary"
                                : "secondary"
                            }
                            size="sm"
                            leftIcon={<FileUp size={14} />}
                            onClick={() => openPoModal(ord)}
                          >
                            {resolvedPoStatus === "PO_DITOLAK"
                              ? "Kirim Ulang PO"
                              : resolvedPoNumber
                                ? "Ubah / Unggah PO"
                                : "Lengkapi PO"}
                          </Button>
                        )}
                    </div>
                  </div>

                  {/* Informasi Jadwal Kunjungan, Petugas, & Account Officer */}
                  <div className="grid grid-cols-1 gap-4 rounded-[var(--radius-md)] border border-gray-200 bg-gray-50/70 p-4 sm:grid-cols-3 text-xs">
                    <div className="space-y-1">
                      <p className="text-gray-500 flex items-center gap-1.5">
                        <Calendar size={13} />
                        <span>Jadwal Kunjungan Inspeksi</span>
                      </p>
                      <p className="tabular-nums font-semibold text-gray-900">
                        {ord.scheduled_at
                          ? formatDateTimeWib(ord.scheduled_at)
                          : "Menunggu konfirmasi jadwal"}
                      </p>
                      {sub?.object_description && (
                        <p className="text-gray-600">{sub.object_description}</p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <p className="text-gray-500 flex items-center gap-1.5">
                        <UserCheck size={13} />
                        <span>Petugas / Inspektur BKI</span>
                      </p>
                      <p className="font-semibold text-gray-900">
                        {ord.assigned_surveyor_name ?? "Sedang ditugaskan"}
                      </p>
                      {sub?.location && <p className="text-gray-600">{sub.location}</p>}
                    </div>

                    <div className="space-y-1">
                      <p className="text-gray-500">Kontak Account Officer BKI</p>
                      <p className="font-semibold text-gray-900">
                        {company?.account_officer?.full_name ?? "BKI Komersil Pontianak"}
                      </p>
                      <div className="flex flex-wrap gap-3 pt-0.5">
                        <a
                          href={`mailto:${company?.account_officer?.email ?? "cs@bki.co.id"}`}
                          className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
                        >
                          <Mail size={12} />
                          <span>Email</span>
                        </a>
                        {company?.account_officer?.phone && (
                          <span className="tabular-nums inline-flex items-center gap-1 text-gray-700">
                            <Phone size={12} />
                            <span>{company.account_officer.phone}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Riwayat Waktu Perubahan Status Order */}
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Riwayat Perubahan Status
                    </h3>
                    <ol className="mt-3 relative ml-2.5 border-l-2 border-gray-200 space-y-3">
                      {history.map((h) => (
                        <li key={h.id} className="ml-4 text-xs">
                          <span className="absolute -left-[5px] mt-1.5 h-2 w-2 rounded-full bg-[var(--primary)] ring-4 ring-white" />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-gray-900">
                              {h.from_status ? `${h.from_status} → ${h.to_status}` : h.to_status}
                            </span>
                            <span className="tabular-nums text-gray-500">
                              {formatDateTimeWib(h.changed_at)}
                            </span>
                          </div>
                          {h.note && <p className="mt-0.5 text-gray-600">{h.note}</p>}
                        </li>
                      ))}
                    </ol>
                  </div>
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(poDialogOrder)}
        onClose={() => setPoDialogOrder(null)}
        title={`Kirim / Unggah PO — ${poDialogOrder?.number ?? ""}`}
        description="Nomor dan dokumen PO diteruskan ke sistem internal BKI Komersil untuk mengonfirmasi penjadwalan order."
      >
        <form onSubmit={(e) => void handleSubmitPo(e)} className="space-y-4">
          {poError && (
            <div className="rounded-[var(--radius-sm)] border border-red-200 bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]">
              {poError}
            </div>
          )}

          <Input
            label="Nomor Purchase Order (PO)"
            required
            placeholder="Mis. PO/KMS/2026/0510"
            value={poNumber}
            onChange={(e) => setPoNumber(e.target.value)}
          />

          <Input
            label="Tanggal Purchase Order (PO)"
            type="date"
            required
            value={poDate}
            onChange={(e) => setPoDate(e.target.value)}
          />

          <Input
            label="Nilai / Estimasi Nilai PO (Opsional)"
            placeholder="Mis. Rp 18.500.000"
            value={poAmount}
            onChange={(e) => setPoAmount(e.target.value)}
          />

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Dokumen Purchase Order (PDF / JPG / PNG, maks. 20 MB)
            </label>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(e) => setPoFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-gray-700 file:mr-3 file:rounded-[var(--radius-md)] file:border file:border-gray-300 file:bg-gray-50 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-gray-800 hover:file:bg-gray-100"
            />
            {poFile && (
              <p className="mt-1 text-[11px] text-gray-600">
                Terpilih: <strong>{poFile.name}</strong> ({formatFileSize(poFile.size)})
              </p>
            )}
          </div>

          <Textarea
            label="Catatan PO (Opsional)"
            placeholder="Mis. PO telah ditandatangani manajemen, siap untuk dijadwalkan survei."
            value={poNote}
            onChange={(e) => setPoNote(e.target.value)}
          />

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setPoDialogOrder(null)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={poSubmitting}
              loadingText="Mengirim PO…"
              leftIcon={<FileUp size={14} />}
            >
              Simpan &amp; Kirim PO
            </Button>
          </div>
        </form>
      </Dialog>

      <DocumentPreviewDialog preview={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}

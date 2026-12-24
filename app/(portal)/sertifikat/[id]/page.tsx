"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Ban,
  Bell,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  History,
  Info,
  Mail,
  OctagonAlert,
  Phone,
  RefreshCw,
  Send,
} from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { CertStatusBadge, DocCategoryBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageSkeleton } from "@/components/ui/Skeleton";
import {
  DocumentPreviewDialog,
  type PreviewDocumentState,
} from "@/components/portal/DocumentPreviewDialog";
import { usePortal } from "@/lib/portal-context";
import {
  cn,
  diffDaysFromWib,
  formatCountdownLabel,
  formatDateId,
  formatDateTimeWib,
  formatFileSize,
  formatRelativeTimeId,
} from "@/lib/utils";

type DetailTab = "data" | "dokumen" | "timeline";

interface TimelineEvent {
  id: string;
  at: string;
  title: string;
  description: string;
  dotColor: string;
  link?: string;
}

function SertifikatDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    company,
    isParentCompany,
    getCompanyName,
    certificates,
    documents,
    reminders,
    submissions,
    orders,
    todayWib,
    nowMs,
    flashedIds,
    getCertificateType,
    canRequestRenewal,
    createSignedDocumentUrl,
    notifyToast,
  } = usePortal();

  const [tab, setTab] = useState<DetailTab>("data");
  const [previewDoc, setPreviewDoc] = useState<PreviewDocumentState | null>(null);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);

  const cert = useMemo(
    () => certificates.find((c) => c.id === params.id),
    [certificates, params.id]
  );

  const certDocs = useMemo(
    () => (cert ? documents.filter((d) => d.certificate_id === cert.id) : []),
    [cert, documents]
  );

  const certReminders = useMemo(
    () => (cert ? reminders.filter((r) => r.certificate_id === cert.id) : []),
    [cert, reminders]
  );

  const relatedSubmissions = useMemo(
    () =>
      cert
        ? submissions.filter((s) => s.renewal_of_certificate_id === cert.id)
        : [],
    [cert, submissions]
  );

  const previousCert = useMemo(
    () =>
      cert?.renewed_from_id
        ? certificates.find((c) => c.id === cert.renewed_from_id)
        : undefined,
    [cert, certificates]
  );

  const replacementCert = useMemo(
    () =>
      cert?.superseded_by_id
        ? certificates.find((c) => c.id === cert.superseded_by_id)
        : undefined,
    [cert, certificates]
  );

  const originatingOrder = useMemo(
    () => (cert ? orders.find((o) => o.resulting_certificate_id === cert.id) : undefined),
    [cert, orders]
  );

  const originatingSubmission = useMemo(
    () =>
      originatingOrder
        ? submissions.find((s) => s.id === originatingOrder.submission_id)
        : undefined,
    [originatingOrder, submissions]
  );

  // Timeline Sertifikat (PRD 6.4 & desain.md 7.5): Permintaan -> PO -> Order -> Terbit -> Reminder -> Pengajuan perpanjangan -> Sertifikat baru
  const timelineEvents = useMemo<TimelineEvent[]>(() => {
    if (!cert) return [];
    const list: TimelineEvent[] = [];

    if (originatingSubmission) {
      list.push({
        id: `origin-sub-${originatingSubmission.id}`,
        at: originatingSubmission.submitted_at ?? originatingSubmission.created_at,
        title: `Permintaan Awal (${originatingSubmission.number ?? originatingSubmission.id})`,
        description: originatingSubmission.po_number
          ? `Referensi PO: ${originatingSubmission.po_number}`
          : "Pengajuan sertifikasi diterima oleh BKI Komersil.",
        dotColor: "#0B4A9E",
        link: "/submission",
      });
    }

    if (originatingOrder) {
      list.push({
        id: `origin-ord-${originatingOrder.id}`,
        at: originatingOrder.completed_at ?? originatingOrder.updated_at,
        title: `Order Inspeksi (${originatingOrder.number ?? originatingOrder.id})`,
        description: originatingOrder.po_number
          ? `PO ${originatingOrder.po_number} · Status: ${originatingOrder.status}`
          : `Status Order: ${originatingOrder.status}`,
        dotColor: "#0A2540",
        link: "/order",
      });
    }

    list.push({
      id: `issue-${cert.id}`,
      at: `${cert.issue_date}T01:00:00.000Z`,
      title: "Sertifikat Diterbitkan",
      description: `Nomor ${cert.certificate_number} diterbitkan oleh BKI Komersil Pontianak, berlaku s.d. ${formatDateId(
        cert.valid_until
      )}.`,
      dotColor: "#0F7B3F",
    });

    for (const rem of certReminders) {
      const sentIso = rem.sent_at ?? rem.scheduled_at;
      const offsetLabel =
        rem.offset_days === null
          ? "Manual"
          : rem.offset_days < 0
          ? `H${rem.offset_days}`
          : `H+${rem.offset_days}`;
      list.push({
        id: rem.id,
        at: sentIso,
        title: `Reminder ${offsetLabel} Terkirim (${rem.channel})`,
        description:
          rem.rendered_body ??
          rem.subject ??
          "Pengingat jatuh tempo dikirim otomatis oleh sistem BKI Komersil.",
        dotColor: "#2A7BDB",
      });
    }

    for (const sub of relatedSubmissions) {
      list.push({
        id: sub.id,
        at: sub.submitted_at ?? sub.created_at,
        title: `Pengajuan Perpanjangan (${sub.number ?? "Draf"})`,
        description: `Status pengajuan: ${sub.status.replace(/_/g, " ")}.`,
        dotColor: "#0B4A9E",
        link: "/submission",
      });
      const linkedOrder = orders.find((o) => o.submission_id === sub.id);
      if (linkedOrder) {
        list.push({
          id: linkedOrder.id,
          at: linkedOrder.updated_at,
          title: `Order Inspeksi ${linkedOrder.number} (${linkedOrder.status})`,
          description: linkedOrder.assigned_surveyor_name
            ? `Petugas: ${linkedOrder.assigned_surveyor_name}`
            : "Diproses oleh BKI Komersil Pontianak.",
          dotColor: "#0A2540",
          link: "/order",
        });
      }
    }

    if (replacementCert) {
      list.push({
        id: `sup-${replacementCert.id}`,
        at: replacementCert.created_at,
        title: "Diperpanjang dengan Sertifikat Baru",
        description: `Digantikan oleh sertifikat nomor ${replacementCert.certificate_number}.`,
        dotColor: "#0F7B3F",
        link: `/sertifikat/${replacementCert.id}`,
      });
    }

    if (cert.revoked_at) {
      list.push({
        id: `rev-${cert.id}`,
        at: cert.revoked_at,
        title: "Sertifikat Dicabut",
        description: cert.revoked_reason ?? "Dicabut berdasarkan ketetapan BKI Komersil.",
        dotColor: "#B42318",
      });
    } else if (cert.status === "KEDALUWARSA") {
      list.push({
        id: `exp-${cert.id}`,
        at: `${cert.valid_until}T17:00:00.000Z`,
        title: "Melewati Tanggal Jatuh Tempo",
        description: `Sertifikat telah berakhir sejak ${formatDateId(
          cert.valid_until
        )}. Segera ajukan perpanjangan agar layanan Anda tidak terganggu.`,
        dotColor: "#B42318",
      });
    }

    return list.sort((a, b) => b.at.localeCompare(a.at));
  }, [cert, certReminders, orders, originatingOrder, originatingSubmission, relatedSubmissions, replacementCert]);

  if (!cert) {
    return (
      <div className="space-y-4">
        <Link
          href="/sertifikat"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] hover:underline"
        >
          <ArrowLeft size={14} />
          <span>Kembali ke My Sertifikat</span>
        </Link>
        <EmptyState
          icon={<OctagonAlert size={24} />}
          title="Sertifikat tidak ditemukan atau bukan milik perusahaan Anda"
          description="Data sertifikat diisolasi per perusahaan sesuai kebijakan keamanan BKI Komersil."
          action={
            <Link href="/sertifikat">
              <Button variant="primary" size="sm">
                Ke Daftar Sertifikat
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const certType = getCertificateType(cert.certificate_type_id);
  const daysLeft = diffDaysFromWib(cert.valid_until, todayWib);
  const allowRenew = canRequestRenewal(cert);

  async function handleOpenDoc(docId: string, downloadDirect: boolean) {
    setBusyDocId(docId);
    const res = await createSignedDocumentUrl(docId);
    setBusyDocId(null);
    if (!res.ok || !res.data) {
      notifyToast({
        title: "Gagal mengakses dokumen",
        description: res.error ?? "Terjadi kendala.",
        tone: "danger",
      });
      return;
    }
    if (downloadDirect) {
      const a = document.createElement("a");
      a.href = res.data.url;
      a.download = res.data.fileName;
      a.click();
    } else {
      setPreviewDoc(res.data);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/sertifikat"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] hover:underline"
        >
          <ArrowLeft size={14} />
          <span>Kembali ke My Sertifikat</span>
        </Link>

        {/* Header Detail Sertifikat (desain.md 8.3) */}
        <div
          className={cn(
            "mt-3 flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 shadow-[var(--shadow-sm)]",
            flashedIds[cert.id] && "realtime-flash"
          )}
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--primary)]">
                {certType?.name ?? "Sertifikasi Komersil"}
              </span>
              <CertStatusBadge status={cert.status} />
              {isParentCompany && (
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  {getCompanyName(cert.company_id)}
                </span>
              )}
            </div>
            <h1 className="tabular-nums text-xl sm:text-2xl font-bold text-gray-900">
              {cert.certificate_number}
            </h1>
            <p className="text-xs sm:text-sm text-gray-600">
              {cert.object_description ?? "—"} · {cert.location ?? "—"}
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-2">
            {cert.status !== "DIPERPANJANG" && cert.status !== "DICABUT" && (
              <div
                className={cn(
                  "tabular-nums inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs sm:text-sm font-semibold",
                  daysLeft < 0
                    ? "bg-[var(--danger-bg)] text-[var(--danger)]"
                    : daysLeft <= 90
                    ? "bg-[var(--warning-bg)] text-[var(--warning)]"
                    : "bg-[var(--success-bg)] text-[var(--success)]"
                )}
              >
                <span>{formatCountdownLabel(daysLeft)}</span>
              </div>
            )}
            {allowRenew && (
              <Button
                variant="primary"
                size="md"
                leftIcon={<Send size={15} />}
                onClick={() => router.push(`/submission?renew=${cert.id}`)}
              >
                Ajukan Perpanjangan
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Peringatan Khusus bila Dicabut atau Kedaluwarsa */}
      {cert.status === "DICABUT" && (
        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-gray-300 bg-gray-100 p-4 text-xs sm:text-sm text-gray-800">
          <Ban size={18} className="mt-0.5 shrink-0 text-gray-600" />
          <div>
            <p className="font-semibold">Sertifikat Ini Berstatus Dicabut (Riwayat)</p>
            <p className="mt-0.5 text-gray-600">
              Dicabut pada {formatDateTimeWib(cert.revoked_at)}. Alasan:{" "}
              {cert.revoked_reason ?? "Tidak disebutkan."}
            </p>
          </div>
        </div>
      )}

      {(originatingSubmission || originatingOrder) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--brand-blue-100)] bg-[var(--brand-blue-50)]/60 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-gray-800">
            <span className="font-semibold text-[var(--primary)]">Jejak Penerbitan:</span>
            {originatingSubmission && (
              <Link
                href="/submission"
                className="tabular-nums rounded bg-white px-2 py-0.5 font-medium text-gray-900 border border-gray-200 hover:border-[var(--primary)]"
              >
                Permintaan {originatingSubmission.number ?? originatingSubmission.id}
              </Link>
            )}
            {(originatingOrder?.po_number || originatingSubmission?.po_number) && (
              <>
                <span className="text-gray-400">→</span>
                <span className="tabular-nums rounded bg-white px-2 py-0.5 font-medium text-gray-900 border border-gray-200">
                  PO {originatingOrder?.po_number ?? originatingSubmission?.po_number}
                </span>
              </>
            )}
            {originatingOrder && (
              <>
                <span className="text-gray-400">→</span>
                <Link
                  href="/order"
                  className="tabular-nums rounded bg-white px-2 py-0.5 font-medium text-gray-900 border border-gray-200 hover:border-[var(--primary)]"
                >
                  Order {originatingOrder.number ?? originatingOrder.id}
                </Link>
              </>
            )}
            <span className="text-gray-400">→</span>
            <span className="tabular-nums rounded bg-emerald-50 px-2 py-0.5 font-semibold text-[var(--success)] border border-emerald-200">
              Sertifikat {cert.certificate_number}
            </span>
          </div>
          {originatingOrder && (
            <Link
              href="/order"
              className="inline-flex items-center gap-1 font-medium text-[var(--primary)] hover:underline"
            >
              <span>Lihat Riwayat Order</span>
              <ArrowUpRight size={13} />
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Area Tab Kiri: Data · Dokumen · Timeline (desain.md 8.3 — tanpa tab Reminder internal) */}
        <div className="space-y-4 lg:col-span-2">
          <div className="flex gap-1 border-b border-[var(--border)] overflow-x-auto">
            {(
              [
                { id: "data", label: "Data Sertifikat", Icon: Info },
                { id: "dokumen", label: `Dokumen (${certDocs.length})`, Icon: FileText },
                { id: "timeline", label: `Timeline (${timelineEvents.length})`, Icon: History },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  "inline-flex min-h-[44px] items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap cursor-pointer",
                  tab === id
                    ? "border-[var(--primary)] text-[var(--primary)]"
                    : "border-transparent text-gray-600 hover:text-gray-900"
                )}
              >
                <Icon size={16} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* TAB DATA */}
          {tab === "data" && (
            <Card>
              <CardBody className="space-y-5">
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
                  <div>
                    <dt className="text-xs text-gray-500">Jenis Sertifikasi</dt>
                    <dd className="mt-0.5 font-semibold text-gray-900">
                      {certType?.name ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Kategori</dt>
                    <dd className="mt-0.5 font-medium text-gray-900">
                      {certType?.category ?? "Komersil"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Nomor Sertifikat</dt>
                    <dd className="tabular-nums mt-0.5 font-semibold text-gray-900">
                      {cert.certificate_number}
                    </dd>
                  </div>
                  {cert.register_no && (
                    <div>
                      <dt className="text-xs text-gray-500">Nomor Register</dt>
                      <dd className="tabular-nums mt-0.5 font-medium text-gray-900">
                        {cert.register_no}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs text-gray-500">Perusahaan Pemilik</dt>
                    <dd className="mt-0.5 font-medium text-gray-900">{getCompanyName(cert.company_id)}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-gray-500">Objek / Instalasi / Peralatan</dt>
                    <dd className="mt-0.5 font-medium text-gray-900">
                      {cert.object_description ?? "—"}
                    </dd>
                  </div>
                  {cert.keterangan && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-gray-500">Keterangan Teknis</dt>
                      <dd className="mt-0.5 font-medium text-gray-900">{cert.keterangan}</dd>
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-gray-500">Lokasi Objek</dt>
                    <dd className="mt-0.5 font-medium text-gray-900">{cert.location ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Tanggal Terbit</dt>
                    <dd className="tabular-nums mt-0.5 font-medium text-gray-900">
                      {formatDateId(cert.issue_date)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Berlaku Sampai</dt>
                    <dd className="tabular-nums mt-0.5 font-semibold text-gray-900">
                      {formatDateId(cert.valid_until)}
                    </dd>
                  </div>
                  {cert.next_inspection_date && (
                    <div>
                      <dt className="text-xs text-gray-500">Jadwal Pemeriksaan Berkala Berikutnya</dt>
                      <dd className="tabular-nums mt-0.5 font-medium text-gray-900">
                        {formatDateId(cert.next_inspection_date)}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs text-gray-500">Ambang Peringatan Jatuh Tempo</dt>
                    <dd className="tabular-nums mt-0.5 font-medium text-gray-900">
                      H-{certType?.expiring_threshold_days ?? 90} hari
                    </dd>
                  </div>
                </dl>

                {/* Tautan ke Sertifikat Sebelumnya / Pengganti (PRD 6.4) */}
                {(previousCert || replacementCert) && (
                  <div className="border-t border-gray-200 pt-4 space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Rantai Perpanjangan Sertifikat
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {previousCert && (
                        <Link
                          href={`/sertifikat/${previousCert.id}`}
                          className="flex items-center justify-between rounded-[var(--radius-md)] border border-gray-200 p-3 text-xs hover:border-[var(--brand-blue-500)] hover:bg-[var(--brand-blue-50)]"
                        >
                          <div>
                            <p className="text-gray-500">Diperpanjang dari sertifikat sebelumnya</p>
                            <p className="tabular-nums mt-0.5 font-semibold text-gray-900">
                              {previousCert.certificate_number}
                            </p>
                          </div>
                          <ArrowUpRight size={16} className="text-[var(--primary)]" />
                        </Link>
                      )}
                      {replacementCert && (
                        <Link
                          href={`/sertifikat/${replacementCert.id}`}
                          className="flex items-center justify-between rounded-[var(--radius-md)] border border-emerald-200 bg-[var(--success-bg)]/50 p-3 text-xs hover:border-[var(--success)]"
                        >
                          <div>
                            <p className="text-[var(--success)] font-medium">
                              Digantikan oleh sertifikat baru
                            </p>
                            <p className="tabular-nums mt-0.5 font-semibold text-gray-900">
                              {replacementCert.certificate_number}
                            </p>
                          </div>
                          <ArrowUpRight size={16} className="text-[var(--success)]" />
                        </Link>
                      )}
                    </div>
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          {/* TAB DOKUMEN */}
          {tab === "dokumen" && (
            <Card>
              <CardBody>
                {certDocs.length === 0 ? (
                  <EmptyState
                    icon={<FileText size={22} />}
                    title="Belum ada dokumen yang ditampilkan di portal"
                    description="Dokumen sertifikat resmi dan laporan pemeriksaan akan muncul di sini setelah ditandai tampil oleh staf BKI Komersil."
                  />
                ) : (
                  <ul className="divide-y divide-[var(--border)]">
                    {certDocs.map((doc) => (
                      <li
                        key={doc.id}
                        className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <DocCategoryBadge category={doc.category} />
                            <span className="tabular-nums text-xs text-gray-500">
                              {formatFileSize(doc.size_bytes)} · v{doc.version_no}
                            </span>
                          </div>
                          <p className="truncate text-sm font-semibold text-gray-900">
                            {doc.file_name}
                          </p>
                          <p className="tabular-nums text-xs text-gray-500">
                            Diunggah: {formatDateTimeWib(doc.created_at)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={busyDocId === doc.id}
                            leftIcon={<Eye size={14} />}
                            onClick={() => void handleOpenDoc(doc.id, false)}
                          >
                            Pratinjau
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            loading={busyDocId === doc.id}
                            leftIcon={<Download size={14} />}
                            onClick={() => void handleOpenDoc(doc.id, true)}
                          >
                            Unduh
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          )}

          {/* TAB TIMELINE (desain.md 7.5) */}
          {tab === "timeline" && (
            <Card>
              <CardBody>
                <ol className="relative ml-3 border-l-2 border-[var(--gray-200)] space-y-6 py-1">
                  {timelineEvents.map((ev) => (
                    <li key={ev.id} className="ml-5">
                      <span
                        style={{ backgroundColor: ev.dotColor }}
                        className="absolute -left-[6px] mt-1.5 h-[10px] w-[10px] rounded-full ring-4 ring-white"
                      />
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-sm font-semibold text-gray-900">{ev.title}</h3>
                        <span className="tabular-nums text-xs text-gray-500">
                          {formatRelativeTimeId(ev.at, nowMs)} · {formatDateTimeWib(ev.at)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs sm:text-sm text-gray-600">{ev.description}</p>
                      {ev.link && (
                        <Link
                          href={ev.link}
                          className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline"
                        >
                          <span>Lihat rincian</span>
                          <ArrowUpRight size={13} />
                        </Link>
                      )}
                    </li>
                  ))}
                </ol>
              </CardBody>
            </Card>
          )}
        </div>

        {/* Sisi Kanan: Kartu Account Officer BKI & Status Perpanjangan (desain.md 8.3) */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <h2 className="text-sm font-semibold text-gray-900">Status Perpanjangan</h2>
            </CardHeader>
            <CardBody className="space-y-3 text-xs sm:text-sm">
              {cert.renewal_in_progress ? (
                <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] bg-[var(--brand-blue-50)] p-3 text-xs text-[var(--primary)]">
                  <RefreshCw size={16} className="mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold">Perpanjangan Sedang Berjalan</p>
                    <p className="mt-0.5 text-gray-700">
                      Pantau progres pemeriksaan pada menu{" "}
                      <Link href="/order" className="font-semibold underline">
                        My Order
                      </Link>
                      .
                    </p>
                  </div>
                </div>
              ) : allowRenew ? (
                <div className="space-y-3">
                  <p className="text-xs text-gray-600">
                    Sertifikat ini memenuhi syarat perpanjangan. Formulir Submission akan terisi
                    otomatis dengan jenis sertifikasi dan data sertifikat ini.
                  </p>
                  <Button
                    variant="primary"
                    className="w-full"
                    onClick={() => router.push(`/submission?renew=${cert.id}`)}
                  >
                    Ajukan Perpanjangan Sekarang
                  </Button>
                </div>
              ) : (
                <div className="flex items-start gap-2 text-xs text-gray-600">
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[var(--success)]" />
                  <span>
                    {cert.status === "AKTIF"
                      ? "Sertifikat masih aktif (> 90 hari). Tombol perpanjangan otomatis tersedia saat memasuki H-90."
                      : "Tidak ada aksi perpanjangan yang diperlukan untuk sertifikat ini."}
                  </span>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="text-sm font-semibold text-gray-900">Account Officer BKI</h2>
            </CardHeader>
            <CardBody className="space-y-2.5 text-xs">
              <p className="text-sm font-semibold text-gray-900">
                {company?.account_officer?.full_name ?? "Layanan Customer BKI Komersil"}
              </p>
              <p className="text-gray-500">BKI Cabang Komersil Pontianak</p>
              <div className="pt-1 space-y-1.5">
                <a
                  href={`mailto:${company?.account_officer?.email ?? "cs@bki.co.id"}`}
                  className="flex items-center gap-2 font-medium text-[var(--primary)] hover:underline"
                >
                  <Mail size={14} />
                  <span>{company?.account_officer?.email ?? "cs@bki.co.id"}</span>
                </a>
                {company?.account_officer?.phone && (
                  <p className="tabular-nums flex items-center gap-2 text-gray-700">
                    <Phone size={14} className="text-gray-400" />
                    <span>{company.account_officer.phone}</span>
                  </p>
                )}
              </div>
              <div className="border-t border-gray-100 pt-2.5 flex items-center gap-1.5 text-[11px] text-gray-500">
                <Bell size={12} />
                <span>Pengingat otomatis aktif mengikuti jadwal profil sertifikasi.</span>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      <DocumentPreviewDialog preview={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}

export default function SertifikatDetailPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SertifikatDetailContent />
    </Suspense>
  );
}

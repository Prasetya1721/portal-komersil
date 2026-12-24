"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Eye, FolderOpen, RotateCcw, Search, Send } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { DOC_CATEGORY_LABELS, DocCategoryBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  DocumentPreviewDialog,
  type PreviewDocumentState,
} from "@/components/portal/DocumentPreviewDialog";
import { usePortal } from "@/lib/portal-context";
import { formatDateTimeWib, formatFileSize } from "@/lib/utils";
import type { DocCategory } from "@/types/database";

export default function MyDokumenPage() {
  const router = useRouter();
  const {
    isParentCompany,
    getCompanyName,
    documents,
    certificates,
    submissions,
    certificateTypes,
    getCertificateType,
    canRequestRenewal,
    createSignedDocumentUrl,
    notifyToast,
  } = usePortal();

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [catFilter, setCatFilter] = useState<string>("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [previewDoc, setPreviewDoc] = useState<PreviewDocumentState | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const enriched = useMemo(() => {
    return documents.map((doc) => {
      const cert = doc.certificate_id
        ? certificates.find((c) => c.id === doc.certificate_id)
        : undefined;
      const sub = doc.submission_id
        ? submissions.find((s) => s.id === doc.submission_id)
        : undefined;
      const certTypeId = cert?.certificate_type_id ?? sub?.certificate_type_id ?? "";
      const certType = certTypeId ? getCertificateType(certTypeId) : undefined;
      return { doc, cert, sub, certTypeId, certType };
    });
  }, [documents, certificates, submissions, getCertificateType]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched.filter(({ doc, cert, sub, certTypeId }) => {
      if (typeFilter && certTypeId !== typeFilter) return false;
      if (catFilter && doc.category !== catFilter) return false;
      const docYmd = doc.created_at.slice(0, 10);
      if (dateFrom && docYmd < dateFrom) return false;
      if (dateTo && docYmd > dateTo) return false;
      if (q) {
        const hit =
          doc.file_name.toLowerCase().includes(q) ||
          (cert?.certificate_number.toLowerCase().includes(q) ?? false) ||
          (sub?.number?.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });
  }, [enriched, typeFilter, catFilter, dateFrom, dateTo, query]);

  async function handleAction(docId: string, directDownload: boolean) {
    setBusyId(docId);
    const res = await createSignedDocumentUrl(docId);
    setBusyId(null);
    if (!res.ok || !res.data) {
      notifyToast({
        title: "Tidak dapat membuka dokumen",
        description: res.error ?? "Akses dokumen ditolak.",
        tone: "danger",
      });
      return;
    }
    if (directDownload) {
      const a = document.createElement("a");
      a.href = res.data.url;
      a.download = res.data.fileName;
      a.click();
    } else {
      setPreviewDoc(res.data);
    }
  }

  function resetFilters() {
    setQuery("");
    setTypeFilter("");
    setCatFilter("");
    setDateFrom("");
    setDateTo("");
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">My Dokumen</h1>
        <p className="mt-0.5 text-xs sm:text-sm text-gray-500">
          Pusat dokumen sertifikat resmi, laporan pemeriksaan, dan berkas pengajuan yang tersedia
          di portal (unduhan diamankan dengan signed URL berumur pendek).
        </p>
      </div>

      {/* Filter Dokumen (PRD 6.5) */}
      <Card>
        <CardBody className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Cari Nama Berkas / Nomor"
              placeholder="Mis. Boiler atau 0123…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              leftIcon={<Search size={16} />}
            />

            <Select
              label="Jenis Sertifikasi"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="">Semua Jenis Sertifikasi</option>
              {certificateTypes.map((ct) => (
                <option key={ct.id} value={ct.id}>
                  {ct.name}
                </option>
              ))}
            </Select>

            <Select
              label="Kategori Dokumen"
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
            >
              <option value="">Semua Kategori</option>
              {(Object.keys(DOC_CATEGORY_LABELS) as DocCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {DOC_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </Select>

            <div className="grid grid-cols-2 gap-2">
              <Input
                label="Dari Tanggal"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
              <Input
                label="Sampai"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>
          </div>

          {(query || typeFilter || catFilter || dateFrom || dateTo) && (
            <div className="flex justify-end border-t border-gray-100 pt-2">
              <Button
                variant="tertiary"
                size="sm"
                leftIcon={<RotateCcw size={14} />}
                onClick={resetFilters}
              >
                Atur Ulang Filter
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FolderOpen size={24} />}
          title="Tidak ada dokumen ditemukan"
          description="Dokumen yang ditandai Tampilkan di Portal oleh staf BKI atau berkas yang Anda unggah pada Submission akan tampil di sini."
        />
      ) : (
        <Card>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Nama Berkas</th>
                  <th className="px-4 py-3 font-medium">Kategori</th>
                  <th className="px-4 py-3 font-medium">Jenis &amp; Referensi</th>
                  <th className="px-4 py-3 text-right font-medium">Ukuran</th>
                  <th className="px-4 py-3 font-medium">Tanggal Unggah</th>
                  <th className="px-5 py-3 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filtered.map(({ doc, cert, sub, certType }) => (
                  <tr key={doc.id} className="hover:bg-[var(--brand-blue-50)]/50">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-gray-900">{doc.file_name}</p>
                      <p className="text-xs text-gray-500">
                        {doc.uploaded_side === "PORTAL"
                          ? "Diunggah perusahaan"
                          : "Diterbitkan BKI Komersil"}
                        {isParentCompany ? ` · ${getCompanyName(doc.company_id)}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <DocCategoryBadge category={doc.category} />
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-medium text-gray-800">{certType?.name ?? "—"}</p>
                      {cert && (
                        <Link
                          href={`/sertifikat/${cert.id}`}
                          className="tabular-nums text-[var(--primary)] hover:underline"
                        >
                          {cert.certificate_number}
                        </Link>
                      )}
                      {!cert && sub && (
                        <Link
                          href="/submission"
                          className="tabular-nums text-[var(--primary)] hover:underline"
                        >
                          {sub.number}
                        </Link>
                      )}
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-right text-xs text-gray-600 whitespace-nowrap">
                      {formatFileSize(doc.size_bytes)}
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-xs text-gray-600 whitespace-nowrap">
                      {formatDateTimeWib(doc.created_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={busyId === doc.id}
                          leftIcon={<Eye size={14} />}
                          onClick={() => void handleAction(doc.id, false)}
                        >
                          Pratinjau
                        </Button>
                        <Button
                          variant={cert && canRequestRenewal(cert) ? "secondary" : "primary"}
                          size="sm"
                          loading={busyId === doc.id}
                          leftIcon={<Download size={14} />}
                          onClick={() => void handleAction(doc.id, true)}
                        >
                          Unduh
                        </Button>
                        {cert && canRequestRenewal(cert) && (
                          <Button
                            variant="primary"
                            size="sm"
                            leftIcon={<Send size={14} />}
                            onClick={() => router.push(`/submission?renew=${cert.id}`)}
                          >
                            Ajukan Perpanjangan
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Kartu Mobile */}
          <div className="divide-y divide-[var(--border)] md:hidden">
            {filtered.map(({ doc, cert, sub, certType }) => (
              <div key={doc.id} className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <DocCategoryBadge category={doc.category} />
                  <span className="tabular-nums text-xs text-gray-500">
                    {formatFileSize(doc.size_bytes)}
                  </span>
                </div>
                <p className="text-sm font-semibold text-gray-900 break-all">{doc.file_name}</p>
                <div className="text-xs text-gray-600 space-y-0.5">
                  {certType && <p>{certType.name}</p>}
                  {cert && (
                    <Link
                      href={`/sertifikat/${cert.id}`}
                      className="tabular-nums font-medium text-[var(--primary)] hover:underline block"
                    >
                      Sertifikat: {cert.certificate_number}
                    </Link>
                  )}
                  {!cert && sub && <p className="tabular-nums">Submission: {sub.number}</p>}
                  <p className="tabular-nums text-gray-500">{formatDateTimeWib(doc.created_at)}</p>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    loading={busyId === doc.id}
                    leftIcon={<Eye size={14} />}
                    onClick={() => void handleAction(doc.id, false)}
                  >
                    Pratinjau
                  </Button>
                  <Button
                    variant={cert && canRequestRenewal(cert) ? "secondary" : "primary"}
                    size="sm"
                    className="flex-1"
                    loading={busyId === doc.id}
                    leftIcon={<Download size={14} />}
                    onClick={() => void handleAction(doc.id, true)}
                  >
                    Unduh
                  </Button>
                  {cert && canRequestRenewal(cert) && (
                    <Button
                      variant="primary"
                      size="sm"
                      className="w-full"
                      leftIcon={<Send size={14} />}
                      onClick={() => router.push(`/submission?renew=${cert.id}`)}
                    >
                      Ajukan Perpanjangan
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <DocumentPreviewDialog preview={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}

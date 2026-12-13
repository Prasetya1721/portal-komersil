"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  FileSpreadsheet,
  Printer,
  RotateCcw,
  Search,
} from "lucide-react";
import { EndorserLogos, Logo } from "@/components/brand/Logo";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { CertStatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { usePortal } from "@/lib/portal-context";
import {
  cn,
  diffDaysFromWib,
  formatDateId,
  formatDateTimeWib,
} from "@/lib/utils";
import type { CertStatus } from "@/types/database";

const PAGE_SIZE = 8;

function SertifikatListContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    company,
    isParentCompany,
    accessibleCompanies,
    selectedCompanyId,
    setSelectedCompanyId,
    getCompanyName,
    certificates,
    certificateTypes,
    todayWib,
    flashedIds,
    getCertificateType,
    canRequestRenewal,
    notifyToast,
  } = usePortal();

  const initialStatus = (searchParams.get("status") as CertStatus | null) ?? "";

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(initialStatus);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<"nearest" | "newest" | "number">("nearest");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return certificates
      .filter((c) => {
        if (typeFilter && c.certificate_type_id !== typeFilter) return false;
        if (statusFilter && c.status !== statusFilter) return false;
        if (dateFrom && c.valid_until < dateFrom) return false;
        if (dateTo && c.valid_until > dateTo) return false;
        if (q) {
          const ctName = getCertificateType(c.certificate_type_id)?.name.toLowerCase() ?? "";
          const compName = getCompanyName(c.company_id).toLowerCase();
          const match =
            c.certificate_number.toLowerCase().includes(q) ||
            (c.object_description?.toLowerCase().includes(q) ?? false) ||
            (c.location?.toLowerCase().includes(q) ?? false) ||
            compName.includes(q) ||
            ctName.includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "newest") return b.issue_date.localeCompare(a.issue_date);
        if (sortBy === "number") return a.certificate_number.localeCompare(b.certificate_number);
        // Default PRD 6.4: jatuh tempo terdekat
        return a.valid_until.localeCompare(b.valid_until);
      });
  }, [certificates, typeFilter, statusFilter, dateFrom, dateTo, query, sortBy, getCertificateType, getCompanyName]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  function resetFilters() {
    setQuery("");
    setTypeFilter("");
    setStatusFilter("");
    setDateFrom("");
    setDateTo("");
    setSortBy("nearest");
    setPage(1);
  }

  function handleExportExcelCsv() {
    const headers = [
      "Perusahaan",
      "Jenis Sertifikasi",
      "Nomor Sertifikat",
      "Objek / Instalasi",
      "Lokasi",
      "Tanggal Terbit",
      "Berlaku Sampai",
      "Sisa Hari (WIB)",
      "Status",
    ];
    const rows = filtered.map((c) => {
      const ct = getCertificateType(c.certificate_type_id);
      const days = diffDaysFromWib(c.valid_until, todayWib);
      return [
        getCompanyName(c.company_id),
        ct?.name ?? "-",
        c.certificate_number,
        c.object_description ?? "-",
        c.location ?? "-",
        c.issue_date,
        c.valid_until,
        String(days),
        c.status,
      ];
    });
    const csvContent =
      "\uFEFF" +
      [headers, ...rows]
        .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(";"))
        .join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Daftar_Sertifikat_${company?.code ?? "BKI"}_${todayWib}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    notifyToast({
      title: "Daftar sertifikat diekspor (Excel CSV)",
      description: `${filtered.length} baris sertifikat berhasil diunduh.`,
      tone: "success",
    });
  }

  function handleExportPdfPrint() {
    window.print();
  }

  function renderDaysCell(daysLeft: number, status: CertStatus) {
    if (status === "DIPERPANJANG" || status === "DICABUT") {
      return <span className="text-gray-500">—</span>;
    }
    if (daysLeft < 0) {
      return (
        <span className="font-semibold text-[var(--danger)]">
          −{Math.abs(daysLeft)} hari
        </span>
      );
    }
    if (daysLeft <= 90) {
      return <span className="font-semibold text-[var(--warning)]">{daysLeft} hari</span>;
    }
    return <span className="font-medium text-[var(--success)]">{daysLeft} hari</span>;
  }

  return (
    <div className="space-y-5">
      {/* Kop Cetak A4 PDF Resmi BKI Komersil (desain.md 9.2 — hanya tampil saat print/PDF) */}
      <div className="hidden print-only border-b-2 border-gray-900 pb-4 mb-4">
        <div className="flex items-center justify-between">
          <Logo variant="color" size="md" showBranchTag />
          <div className="text-right text-xs">
            <p className="font-bold">LAPORAN DAFTAR SERTIFIKAT CUSTOMER</p>
            <p>{company?.name}</p>
            <p>Dicetak: {formatDateTimeWib(new Date().toISOString())}</p>
          </div>
        </div>
      </div>

      {/* Header Halaman */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between no-print">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">My Sertifikat</h1>
          <p className="mt-0.5 text-xs sm:text-sm text-gray-500">
            {isParentCompany
              ? `Seluruh sertifikat milik ${company?.name} dan anak perusahaannya (diurutkan jatuh tempo terdekat).`
              : `Seluruh sertifikat komersil milik ${company?.name} (diurutkan jatuh tempo terdekat).`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isParentCompany && (
            <select
              aria-label="Filter perusahaan sertifikat"
              value={selectedCompanyId}
              onChange={(e) => {
                setSelectedCompanyId(e.target.value);
                setPage(1);
              }}
              className="min-h-[36px] rounded-[var(--radius-md)] border border-gray-300 bg-white px-2.5 text-xs font-medium text-gray-800"
            >
              <option value="ALL">Semua Perusahaan ({accessibleCompanies.length})</option>
              {accessibleCompanies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.parent_company_id ? `Anak: ${c.name}` : `Induk: ${c.name}`}
                </option>
              ))}
            </select>
          )}
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<FileSpreadsheet size={15} />}
            onClick={handleExportExcelCsv}
          >
            Ekspor Excel
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Printer size={15} />}
            onClick={handleExportPdfPrint}
          >
            Ekspor PDF
          </Button>
        </div>
      </div>

      {/* Panel Filter & Pencarian (PRD 6.4) */}
      <Card className="no-print">
        <CardBody className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Cari Nomor / Objek / Lokasi"
              placeholder="Mis. BKI-PTK/K3 atau Boiler…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search size={16} />}
            />

            <Select
              label="Jenis Sertifikasi"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua Jenis Sertifikasi</option>
              {certificateTypes.map((ct) => (
                <option key={ct.id} value={ct.id}>
                  {ct.name}
                </option>
              ))}
            </Select>

            <Select
              label="Status Sertifikat"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua Status</option>
              <option value="AKTIF">Aktif</option>
              <option value="AKAN_JATUH_TEMPO">Akan Jatuh Tempo</option>
              <option value="KEDALUWARSA">Kedaluwarsa</option>
              <option value="DALAM_PERPANJANGAN">Dalam Perpanjangan</option>
              <option value="DIPERPANJANG">Diperpanjang (Riwayat)</option>
              <option value="DICABUT">Dicabut (Riwayat)</option>
            </Select>

            <Select
              label="Urutkan"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "nearest" | "newest" | "number")}
            >
              <option value="nearest">Jatuh tempo terdekat (Default)</option>
              <option value="newest">Tanggal terbit terbaru</option>
              <option value="number">Nomor sertifikat (A–Z)</option>
            </Select>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-gray-100 pt-3">
            <div className="flex flex-wrap items-end gap-3">
              <Input
                label="Jatuh Tempo Dari"
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
              />
              <Input
                label="Sampai Tanggal"
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            {(query || typeFilter || statusFilter || dateFrom || dateTo) && (
              <Button
                variant="tertiary"
                size="sm"
                leftIcon={<RotateCcw size={14} />}
                onClick={resetFilters}
              >
                Atur Ulang Filter
              </Button>
            )}
          </div>
        </CardBody>
      </Card>

      {/* Tabel Desktop & Kartu Bertumpuk Mobile */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 size={24} />}
          title={
            certificates.length === 0
              ? "Belum ada sertifikat tercatat"
              : "Tidak ada sertifikat yang sesuai filter"
          }
          description={
            certificates.length === 0
              ? "Belum ada sertifikat tercatat. Hubungi Account Officer BKI Komersil Anda."
              : "Ubah kata kunci pencarian atau atur ulang filter untuk melihat daftar lengkap."
          }
          action={
            certificates.length > 0 ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Tampilkan Semua Sertifikat
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          {/* Tabel Desktop (desain.md 7.3) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Jenis Sertifikasi</th>
                  <th className="px-4 py-3 font-medium">Nomor Sertifikat</th>
                  <th className="px-4 py-3 font-medium">Objek / Lokasi</th>
                  <th className="px-4 py-3 font-medium">Terbit</th>
                  <th className="px-4 py-3 font-medium">Berlaku s.d.</th>
                  <th className="px-4 py-3 text-right font-medium">Sisa Hari</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium no-print">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {paginated.map((cert) => {
                  const ct = getCertificateType(cert.certificate_type_id);
                  const daysLeft = diffDaysFromWib(cert.valid_until, todayWib);
                  const allowRenew = canRequestRenewal(cert);

                  return (
                    <tr
                      key={cert.id}
                      className={cn(
                        "min-h-[48px] transition-colors hover:bg-[var(--brand-blue-50)]",
                        flashedIds[cert.id] && "realtime-flash"
                      )}
                    >
                      <td className="px-4 py-3.5 font-medium text-gray-900">
                        <p>{ct?.name ?? "Sertifikasi"}</p>
                        {isParentCompany && (
                          <span className="mt-0.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                            {getCompanyName(cert.company_id)}
                          </span>
                        )}
                      </td>
                      <td className="tabular-nums px-4 py-3.5">
                        <Link
                          href={`/sertifikat/${cert.id}`}
                          className="font-semibold text-[var(--primary)] hover:underline"
                        >
                          {cert.certificate_number}
                        </Link>
                      </td>
                      <td className="max-w-[250px] px-4 py-3.5">
                        <p className="truncate font-medium text-gray-800">
                          {cert.object_description ?? "—"}
                        </p>
                        <p className="truncate text-xs text-gray-500">{cert.location ?? "—"}</p>
                      </td>
                      <td className="tabular-nums px-4 py-3.5 text-xs text-gray-600 whitespace-nowrap">
                        {formatDateId(cert.issue_date)}
                      </td>
                      <td className="tabular-nums px-4 py-3.5 text-xs font-medium text-gray-900 whitespace-nowrap">
                        {formatDateId(cert.valid_until)}
                      </td>
                      <td className="tabular-nums px-4 py-3.5 text-right text-xs whitespace-nowrap">
                        {renderDaysCell(daysLeft, cert.status)}
                      </td>
                      <td className="px-4 py-3.5">
                        <CertStatusBadge status={cert.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap no-print">
                        <div className="inline-flex items-center gap-1.5">
                          <Link href={`/sertifikat/${cert.id}`}>
                            <Button variant="secondary" size="sm">
                              Detail
                            </Button>
                          </Link>
                          {allowRenew && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => router.push(`/submission?renew=${cert.id}`)}
                            >
                              Perpanjang
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Kartu Bertumpuk Mobile — nyaman di lebar 360px (desain.md 7.3 & Kriteria 12.9) */}
          <div className="divide-y divide-[var(--border)] md:hidden">
            {paginated.map((cert) => {
              const ct = getCertificateType(cert.certificate_type_id);
              const daysLeft = diffDaysFromWib(cert.valid_until, todayWib);
              const allowRenew = canRequestRenewal(cert);

              return (
                <div
                  key={cert.id}
                  className={cn("p-4 space-y-2.5", flashedIds[cert.id] && "realtime-flash")}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[var(--primary)]">
                        {ct?.name ?? "Sertifikasi"}
                      </p>
                      {isParentCompany && (
                        <p className="text-[11px] font-medium text-slate-600">
                          {getCompanyName(cert.company_id)}
                        </p>
                      )}
                      <Link
                        href={`/sertifikat/${cert.id}`}
                        className="tabular-nums text-sm font-bold text-gray-900 hover:underline"
                      >
                        {cert.certificate_number}
                      </Link>
                    </div>
                    <CertStatusBadge status={cert.status} />
                  </div>

                  <div className="text-xs text-gray-700">
                    <p className="font-medium">{cert.object_description ?? "—"}</p>
                    <p className="text-gray-500">{cert.location ?? "—"}</p>
                  </div>

                  <div className="tabular-nums flex items-center justify-between border-t border-gray-100 pt-2 text-xs">
                    <span className="text-gray-500">
                      Berlaku s.d.{" "}
                      <strong className="text-gray-900">{formatDateId(cert.valid_until)}</strong>
                    </span>
                    {renderDaysCell(daysLeft, cert.status)}
                  </div>

                  <div className="flex gap-2 pt-1 no-print">
                    <Link href={`/sertifikat/${cert.id}`} className="flex-1">
                      <Button variant="secondary" size="sm" className="w-full">
                        Lihat Detail
                      </Button>
                    </Link>
                    {allowRenew && (
                      <Button
                        variant="primary"
                        size="sm"
                        className="flex-1"
                        onClick={() => router.push(`/submission?renew=${cert.id}`)}
                      >
                        Ajukan Perpanjangan
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Paginasi Server-Style */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-3 text-xs text-gray-600 no-print">
            <span className="tabular-nums">
              Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filtered.length)} dari {filtered.length} sertifikat
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                leftIcon={<ChevronLeft size={14} />}
              >
                Sebelumnya
              </Button>
              <span className="tabular-nums px-2 font-medium">
                Hal. {safePage} / {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                rightIcon={<ChevronRight size={14} />}
              >
                Berikutnya
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Footer Cetak A4 PDF (desain.md 9.2) */}
      <div className="hidden print-only mt-8 border-t border-gray-300 pt-4 text-xs text-gray-600">
        <div className="flex items-center justify-between">
          <EndorserLogos variant="color" />
          <span>PT Biro Klasifikasi Indonesia (Persero) — Cabang Komersil Pontianak</span>
        </div>
      </div>
    </div>
  );
}

export default function MySertifikatPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SertifikatListContent />
    </Suspense>
  );
}

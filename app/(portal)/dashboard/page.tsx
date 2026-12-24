"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  ClockAlert,
  GitBranch,
  Mail,
  MapPin,
  OctagonAlert,
  Phone,
  RefreshCw,
  Table2,
  BarChart3,
  UserCheck,
} from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { CertStatusBadge, OrderStatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { usePortal } from "@/lib/portal-context";
import {
  cn,
  diffDaysFromWib,
  formatCountdownLabel,
  formatDateId,
  formatRelativeTimeId,
  getNext12MonthsWib,
} from "@/lib/utils";
import type { CertStatus } from "@/types/database";

export default function DashboardPage() {
  const router = useRouter();
  const {
    company,
    parentCompany,
    subsidiaries,
    accessibleCompanies,
    isParentCompany,
    selectedCompanyId,
    setSelectedCompanyId,
    getCompanyName,
    certificates,
    orders,
    notifications,
    todayWib,
    nowMs,
    flashedIds,
    getCertificateType,
    markNotificationRead,
  } = usePortal();

  const [showTimelineTable, setShowTimelineTable] = useState(false);

  const counts = useMemo(() => {
    let aktif = 0;
    let akanJatuhTempo = 0;
    let kedaluwarsa = 0;
    let dalamPerpanjangan = 0;
    for (const c of certificates) {
      if (c.status === "AKTIF") aktif++;
      else if (c.status === "AKAN_JATUH_TEMPO") akanJatuhTempo++;
      else if (c.status === "KEDALUWARSA") kedaluwarsa++;
      else if (c.status === "DALAM_PERPANJANGAN") dalamPerpanjangan++;
    }
    return { aktif, akanJatuhTempo, kedaluwarsa, dalamPerpanjangan };
  }, [certificates]);

  // Bagian "Perlu Perhatian": jatuh tempo <= ambang (90 hari) dan kedaluwarsa (PRD 6.2)
  const attentionCerts = useMemo(() => {
    return certificates
      .filter((c) => c.status === "AKAN_JATUH_TEMPO" || c.status === "KEDALUWARSA")
      .sort((a, b) => a.valid_until.localeCompare(b.valid_until));
  }, [certificates]);

  // Timeline jatuh tempo 12 bulan ke depan (PRD 6.2 & desain.md 10 tabel alternatif)
  const expiryTimeline = useMemo(() => {
    const months = getNext12MonthsWib(todayWib);
    const activeCerts = certificates.filter(
      (c) =>
        c.status === "AKTIF" ||
        c.status === "AKAN_JATUH_TEMPO" ||
        c.status === "DALAM_PERPANJANGAN"
    );
    return months.map((m, idx) => {
      const matching = activeCerts.filter((c) => c.valid_until.startsWith(m.key));
      return {
        ...m,
        count: matching.length,
        isNear: idx <= 2,
      };
    });
  }, [certificates, todayWib]);

  const maxMonthCount = useMemo(
    () => Math.max(1, ...expiryTimeline.map((m) => m.count)),
    [expiryTimeline]
  );

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== "SELESAI" && o.status !== "DIBATALKAN"),
    [orders]
  );

  const profileCompany = useMemo(() => {
    if (isParentCompany && selectedCompanyId !== "ALL") {
      return accessibleCompanies.find((c) => c.id === selectedCompanyId) ?? company;
    }
    return company;
  }, [accessibleCompanies, company, isParentCompany, selectedCompanyId]);

  const kpiCards: Array<{
    status: CertStatus;
    label: string;
    value: number;
    caption: string;
    accentBg: string;
    accentFg: string;
    Icon: React.ComponentType<{ size?: number }>;
  }> = [
    {
      status: "AKTIF",
      label: "Total Sertifikat Aktif",
      value: counts.aktif,
      caption: "Berlaku > 90 hari ke depan",
      accentBg: "#E7F6EC",
      accentFg: "#0F7B3F",
      Icon: CheckCircle2,
    },
    {
      status: "AKAN_JATUH_TEMPO",
      label: "Akan Jatuh Tempo",
      value: counts.akanJatuhTempo,
      caption: "Jatuh tempo ≤ 90 hari",
      accentBg: "#FFF4DB",
      accentFg: "#9A5B00",
      Icon: ClockAlert,
    },
    {
      status: "KEDALUWARSA",
      label: "Kedaluwarsa",
      value: counts.kedaluwarsa,
      caption: "Melewati tanggal berlaku",
      accentBg: "#FDE8E7",
      accentFg: "#B42318",
      Icon: OctagonAlert,
    },
    {
      status: "DALAM_PERPANJANGAN",
      label: "Dalam Perpanjangan",
      value: counts.dalamPerpanjangan,
      caption: "Sedang diproses BKI Komersil",
      accentBg: "#E3EEFB",
      accentFg: "#0B4A9E",
      Icon: RefreshCw,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header sapaan perusahaan */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-gray-500">
            Dashboard Pemantauan Sertifikat · {company?.code ?? "BKI Komersil"}
            {parentCompany ? ` · Anak dari ${parentCompany.name}` : ""}
          </p>
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">
            Halo, {company?.name ?? "Perusahaan Anda"}
          </h1>
          {isParentCompany && (
            <p className="mt-1 text-xs text-[var(--primary)] font-medium">
              Akses Perusahaan Induk: menampilkan{" "}
              {selectedCompanyId === "ALL"
                ? `semua sertifikat (${company?.name} + ${subsidiaries.length} anak perusahaan)`
                : getCompanyName(selectedCompanyId)}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isParentCompany && (
            <select
              aria-label="Filter cakupan perusahaan di dashboard"
              value={selectedCompanyId}
              onChange={(e) => setSelectedCompanyId(e.target.value)}
              className="min-h-[36px] rounded-[var(--radius-md)] border border-gray-300 bg-white px-2.5 text-xs font-medium text-gray-800"
            >
              <option value="ALL">Semua Perusahaan (Induk + {subsidiaries.length} Anak)</option>
              {accessibleCompanies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.parent_company_id ? `Anak: ${c.name}` : `Induk: ${c.name}`}
                </option>
              ))}
            </select>
          )}
          <Link href="/sertifikat">
            <Button variant="secondary" size="sm">
              Lihat Semua Sertifikat
            </Button>
          </Link>
          <Link href="/submission">
            <Button variant="primary" size="sm">
              + Pengajuan Sertifikasi
            </Button>
          </Link>
        </div>
      </div>

      {/* 4 Kartu KPI dapat diklik untuk menyaring daftar (PRD 6.2 & desain.md 7.4) */}
      <section aria-label="Ringkasan status sertifikat" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map(({ status, label, value, caption, accentBg, accentFg, Icon }) => (
          <Link
            key={status}
            href={`/sertifikat?status=${status}`}
            className="group rounded-[var(--radius-md)] border border-[var(--border)] bg-white p-4 shadow-[var(--shadow-sm)] transition-all hover:border-[var(--brand-blue-500)] hover:shadow-[var(--shadow-md)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                style={{ backgroundColor: accentBg, color: accentFg }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg"
              >
                <Icon size={18} />
              </span>
              <ArrowRight
                size={15}
                className="text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--primary)]"
              />
            </div>
            <p className="mt-3 text-xs font-medium text-gray-600">{label}</p>
            <p className="tabular-nums mt-1 text-[28px] sm:text-[32px] leading-9 font-bold text-gray-900">
              {value}
            </p>
            <p className="mt-1 text-[11px] text-gray-500">{caption}</p>
          </Link>
        ))}
      </section>

      {/* Profil Perusahaan & Kontak PIC terintegrasi di Dashboard */}
      {profileCompany && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--brand-blue-50)] text-[var(--primary)]">
                <Building2 size={18} />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-gray-900">Profil Perusahaan</h2>
                  <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700 tabular-nums">
                    {profileCompany.code ?? "CUST-BKI"}
                  </span>
                  {profileCompany.parent_company_id ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-[var(--primary)]">
                      <GitBranch size={11} />
                      <span>Anak Perusahaan</span>
                    </span>
                  ) : isParentCompany ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-[var(--success)]">
                      <GitBranch size={11} />
                      <span>Perusahaan Induk · {subsidiaries.length} Anak</span>
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-gray-500">
                  Identitas entitas, kontak penanggung jawab (PIC), dan Account Officer BKI Komersil
                </p>
              </div>
            </div>
            <Link href="/my-company">
              <Button variant="secondary" size="sm" rightIcon={<ArrowRight size={14} />}>
                Kelola Profil
              </Button>
            </Link>
          </CardHeader>
          <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs sm:text-sm">
            <div className="space-y-1.5 rounded-[var(--radius-md)] border border-gray-200 bg-gray-50/60 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                Identitas &amp; Alamat
              </p>
              <p className="text-sm font-semibold text-gray-900">{profileCompany.name}</p>
              <p className="text-xs text-gray-600">
                {profileCompany.industry ?? "Perusahaan Customer BKI Komersil"}
              </p>
              <p className="tabular-nums text-xs text-gray-600">
                NPWP: <strong className="text-gray-800">{profileCompany.npwp ?? "—"}</strong>
              </p>
              <p className="flex items-start gap-1.5 text-xs text-gray-600 pt-0.5">
                <MapPin size={13} className="mt-0.5 shrink-0 text-gray-400" />
                <span>
                  {profileCompany.address ?? "—"}
                  {profileCompany.city ? `, ${profileCompany.city}` : ""}
                  {profileCompany.province ? `, ${profileCompany.province}` : ""}
                </span>
              </p>
            </div>

            <div className="space-y-1.5 rounded-[var(--radius-md)] border border-gray-200 bg-white p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--primary)]">
                <UserCheck size={13} />
                <span>Penanggung Jawab (PIC)</span>
              </p>
              <p className="text-sm font-semibold text-gray-900">
                {profileCompany.pic_name ?? "Belum diatur"}
              </p>
              <p className="text-xs text-gray-500">
                {profileCompany.pic_title ?? "PIC Perusahaan"}
              </p>
              <div className="space-y-1 pt-0.5 text-xs text-gray-700">
                <p className="flex items-center gap-1.5 truncate">
                  <Mail size={12} className="shrink-0 text-gray-400" />
                  <span className="truncate">{profileCompany.pic_email ?? "—"}</span>
                </p>
                <p className="tabular-nums flex items-center gap-1.5">
                  <Phone size={12} className="shrink-0 text-gray-400" />
                  <span>{profileCompany.pic_whatsapp ?? "—"}</span>
                </p>
              </div>
              {profileCompany.backup_pic_name && (
                <p className="border-t border-gray-100 pt-1.5 text-[11px] text-gray-500">
                  PIC Cadangan: <strong className="text-gray-700">{profileCompany.backup_pic_name}</strong>
                </p>
              )}
            </div>

            <div className="space-y-1.5 rounded-[var(--radius-md)] border border-[var(--brand-blue-100)] bg-[var(--brand-blue-50)]/45 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--primary)]">
                Account Officer BKI Komersil
              </p>
              <p className="text-sm font-semibold text-gray-900">
                {profileCompany.account_officer?.full_name ?? "Tim BKI Komersil Pontianak"}
              </p>
              <p className="text-xs text-gray-500">BKI Cabang Komersil Pontianak</p>
              <div className="space-y-1 pt-0.5 text-xs text-gray-700">
                <a
                  href={`mailto:${profileCompany.account_officer?.email ?? "cs@bki.co.id"}`}
                  className="flex items-center gap-1.5 font-medium text-[var(--primary)] hover:underline truncate"
                >
                  <Mail size={12} className="shrink-0" />
                  <span className="truncate">{profileCompany.account_officer?.email ?? "cs@bki.co.id"}</span>
                </a>
                {profileCompany.account_officer?.phone && (
                  <p className="tabular-nums flex items-center gap-1.5">
                    <Phone size={12} className="shrink-0 text-gray-400" />
                    <span>{profileCompany.account_officer.phone}</span>
                  </p>
                )}
              </div>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Bagian "Perlu Perhatian" (PRD 6.2 & desain.md 8.2) */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ClockAlert size={18} className="text-[var(--warning)]" />
            <div>
              <h2 className="text-base font-semibold text-gray-900">Perlu Perhatian</h2>
              <p className="text-xs text-gray-500">
                Sertifikat yang akan jatuh tempo ≤ 90 hari atau telah kedaluwarsa
              </p>
            </div>
          </div>
          <span className="tabular-nums rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-700">
            {attentionCerts.length} sertifikat
          </span>
        </CardHeader>
        <CardBody className="p-0 sm:p-0">
          {attentionCerts.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<CheckCircle2 size={22} />}
                title="Seluruh sertifikat dalam kondisi aman"
                description="Tidak ada sertifikat yang jatuh tempo dalam 90 hari ke depan atau kedaluwarsa."
              />
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {attentionCerts.map((cert) => {
                const certType = getCertificateType(cert.certificate_type_id);
                const daysLeft = diffDaysFromWib(cert.valid_until, todayWib);
                const isExpired = daysLeft < 0;

                return (
                  <li
                    key={cert.id}
                    className={cn(
                      "flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 hover:bg-[var(--brand-blue-50)]/50 transition-colors",
                      flashedIds[cert.id] && "realtime-flash"
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CertStatusBadge status={cert.status} />
                        <span className="text-xs font-semibold text-[var(--primary)]">
                          {certType?.name ?? "Sertifikasi Komersil"}
                        </span>
                        <span className="text-xs text-gray-400">·</span>
                        <Link
                          href={`/sertifikat/${cert.id}`}
                          className="tabular-nums text-xs sm:text-sm font-semibold text-gray-900 hover:text-[var(--primary)] hover:underline"
                        >
                          {cert.certificate_number}
                        </Link>
                        {isParentCompany && (
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            {getCompanyName(cert.company_id)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-gray-700 truncate">
                        {cert.object_description ?? "Objek sertifikasi"} —{" "}
                        <span className="text-gray-500">{cert.location ?? "-"}</span>
                      </p>
                      <div className="tabular-nums flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="text-gray-500">
                          {isExpired ? "Berakhir sejak" : "Berlaku s.d."}{" "}
                          <strong className="text-gray-800">{formatDateId(cert.valid_until)}</strong>
                        </span>
                        <span
                          className={cn(
                            "font-semibold",
                            isExpired ? "text-[var(--danger)]" : "text-[var(--warning)]"
                          )}
                        >
                          {formatCountdownLabel(daysLeft)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Link href={`/sertifikat/${cert.id}`}>
                        <Button variant="secondary" size="sm">
                          Detail
                        </Button>
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      {/* Grid Bawah: Timeline Jatuh Tempo 12 Bulan + Order Berjalan & Notifikasi */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Timeline Jatuh Tempo 12 Bulan ke Depan */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center gap-2">
              <CalendarClock size={18} className="text-[var(--primary)]" />
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  Jatuh Tempo 12 Bulan ke Depan
                </h2>
                <p className="text-xs text-gray-500">
                  Sebaran jadwal berakhirnya sertifikat perusahaan (WIB)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowTimelineTable((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              {showTimelineTable ? <BarChart3 size={14} /> : <Table2 size={14} />}
              <span>{showTimelineTable ? "Tampilan Grafik" : "Tabel Alternatif"}</span>
            </button>
          </CardHeader>
          <CardBody>
            {showTimelineTable ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">Bulan</th>
                      <th className="px-3 py-2 text-right font-medium">Jumlah Jatuh Tempo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 tabular-nums">
                    {expiryTimeline.map((item) => (
                      <tr key={item.key}>
                        <td className="px-3 py-2 text-gray-800">{item.fullLabel}</td>
                        <td className="px-3 py-2 text-right font-semibold text-gray-900">
                          {item.count} sertifikat
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div>
                <div className="grid grid-cols-6 gap-2.5 sm:grid-cols-12 items-end pt-4 pb-2 min-h-[170px]">
                  {expiryTimeline.map((item) => {
                    const heightPct =
                      item.count === 0 ? 8 : Math.max(20, Math.round((item.count / maxMonthCount) * 110));
                    return (
                      <div key={item.key} className="flex flex-col items-center gap-1.5">
                        <span
                          className={cn(
                            "tabular-nums text-xs font-semibold",
                            item.count > 0 ? "text-gray-900" : "text-gray-400"
                          )}
                        >
                          {item.count}
                        </span>
                        <div className="flex h-[116px] w-full items-end justify-center rounded-md bg-gray-100/80 p-1">
                          <div
                            style={{
                              height: `${heightPct}px`,
                              backgroundColor:
                                item.count === 0
                                  ? "#D0D5DD"
                                  : item.isNear
                                  ? "#9A5B00"
                                  : "var(--brand-blue-500)",
                            }}
                            className="w-full max-w-[22px] rounded-sm transition-all"
                            title={`${item.fullLabel}: ${item.count} sertifikat`}
                          />
                        </div>
                        <span className="text-[10px] font-medium text-gray-600 text-center leading-tight">
                          {item.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-gray-100 pt-3 text-xs text-gray-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#9A5B00]" />
                    <span>≤ 90 hari (segera siapkan perpanjangan)</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[var(--brand-blue-500)]" />
                    <span>&gt; 90 hari ke depan</span>
                  </span>
                </div>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Kolom Kanan: Ringkasan Order Berjalan & Notifikasi Terbaru */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <ClipboardList size={17} className="text-[var(--primary)]" />
                <h2 className="text-sm font-semibold text-gray-900">Order Berjalan</h2>
              </div>
              <Link href="/order" className="text-xs font-medium text-[var(--primary)] hover:underline">
                Lihat semua
              </Link>
            </CardHeader>
            <CardBody className="space-y-3">
              {activeOrders.length === 0 ? (
                <p className="text-xs text-gray-500">Belum ada order inspeksi yang sedang berjalan.</p>
              ) : (
                activeOrders.slice(0, 3).map((ord) => {
                  const ct = getCertificateType(ord.certificate_type_id);
                  return (
                    <Link
                      key={ord.id}
                      href="/order"
                      className={cn(
                        "block rounded-[var(--radius-md)] border border-gray-200 p-3 hover:border-[var(--brand-blue-500)] hover:bg-[var(--brand-blue-50)]/40 transition-colors",
                        flashedIds[ord.id] && "realtime-flash"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="tabular-nums text-xs font-semibold text-gray-900">
                          {ord.number}
                        </span>
                        <OrderStatusBadge status={ord.status} />
                      </div>
                      <p className="mt-1 text-xs font-medium text-gray-700">
                        {ct?.name ?? "Sertifikasi"}
                      </p>
                      {ord.scheduled_at && (
                        <p className="tabular-nums mt-1 text-[11px] text-gray-500">
                          Jadwal kunjungan: {formatDateId(ord.scheduled_at)}
                        </p>
                      )}
                    </Link>
                  );
                })
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Bell size={17} className="text-[var(--primary)]" />
                <h2 className="text-sm font-semibold text-gray-900">Notifikasi Terbaru</h2>
              </div>
              <Link
                href="/notifikasi"
                className="text-xs font-medium text-[var(--primary)] hover:underline"
              >
                Semua
              </Link>
            </CardHeader>
            <CardBody className="p-0 sm:p-0">
              {notifications.length === 0 ? (
                <p className="p-4 text-xs text-gray-500">Belum ada notifikasi.</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {notifications.slice(0, 4).map((n) => (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          void markNotificationRead(n.id);
                          if (n.link) router.push(n.link);
                        }}
                        className="flex w-full flex-col items-start gap-0.5 px-4 py-3 text-left hover:bg-[var(--brand-blue-50)]/60 cursor-pointer"
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-gray-900 line-clamp-1">
                            {n.title}
                          </span>
                          {!n.read_at && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--brand-blue-500)]" />
                          )}
                        </div>
                        <span className="text-[11px] text-gray-500">
                          {formatRelativeTimeId(n.created_at, nowMs)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}

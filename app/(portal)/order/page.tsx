"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Calendar,
  Check,
  ClipboardList,
  Mail,
  Phone,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { OrderStatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { usePortal } from "@/lib/portal-context";
import { cn, formatDateTimeWib } from "@/lib/utils";
import type { OrderStatus } from "@/types/database";

const ORDER_STAGES: Array<{ key: OrderStatus; label: string }> = [
  { key: "DITERIMA", label: "Diterima" },
  { key: "PENJADWALAN", label: "Penjadwalan" },
  { key: "PEMERIKSAAN", label: "Pemeriksaan / Inspeksi" },
  { key: "PENERBITAN", label: "Penerbitan Sertifikat" },
  { key: "SELESAI", label: "Selesai" },
];

export default function MyOrderPage() {
  const {
    company,
    isParentCompany,
    getCompanyName,
    orders,
    orderHistory,
    submissions,
    certificates,
    flashedIds,
    isSupabaseMode,
    getCertificateType,
    simulateAdvanceActiveOrder,
  } = usePortal();

  const [statusFilter, setStatusFilter] = useState("");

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
            const stageIdx = ORDER_STAGES.findIndex((s) => s.key === ord.status);

            return (
              <Card
                key={ord.id}
                className={cn(flashedIds[ord.id] && "realtime-flash")}
              >
                <CardHeader>
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums text-base font-bold text-gray-900">
                        {ord.number}
                      </span>
                      <OrderStatusBadge status={ord.status} />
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
                  {/* Progres 5 Tahap Order (PRD 6.8) */}
                  {ord.status !== "DIBATALKAN" && (
                    <ol className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                      {ORDER_STAGES.map((st, idx) => {
                        const completed = stageIdx > idx || ord.status === "SELESAI";
                        const current = stageIdx === idx && ord.status !== "SELESAI";
                        return (
                          <li
                            key={st.key}
                            className={cn(
                              "flex items-center gap-2.5 rounded-[var(--radius-sm)] border px-3 py-2 text-xs",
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
    </div>
  );
}

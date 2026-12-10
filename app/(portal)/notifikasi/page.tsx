"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  ClipboardList,
  ClockAlert,
  FileCheck2,
  FolderOpen,
  MessageSquare,
  Send,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { usePortal } from "@/lib/portal-context";
import { cn, formatDateTimeWib, formatRelativeTimeId } from "@/lib/utils";
import type { NotifType } from "@/types/database";

const TYPE_LABELS: Record<NotifType, string> = {
  REMINDER: "Reminder Jatuh Tempo",
  SERTIFIKAT: "Sertifikat",
  DOKUMEN: "Dokumen Baru",
  SUBMISSION: "Submission",
  ORDER: "Order Inspeksi",
  PESAN: "Pesan BKI",
  SISTEM: "Sistem",
};

function getNotifIcon(type: NotifType) {
  switch (type) {
    case "REMINDER":
      return <ClockAlert size={18} className="text-[var(--warning)]" />;
    case "SERTIFIKAT":
      return <FileCheck2 size={18} className="text-[var(--success)]" />;
    case "DOKUMEN":
      return <FolderOpen size={18} className="text-[var(--primary)]" />;
    case "SUBMISSION":
      return <Send size={18} className="text-[var(--primary)]" />;
    case "ORDER":
      return <ClipboardList size={18} className="text-[var(--primary)]" />;
    default:
      return <MessageSquare size={18} className="text-gray-600" />;
  }
}

export default function NotifikasiPage() {
  const router = useRouter();
  const {
    notifications,
    unreadNotifCount,
    nowMs,
    markNotificationRead,
    markAllNotificationsRead,
  } = usePortal();

  const [onlyUnread, setOnlyUnread] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>("");

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (onlyUnread && n.read_at) return false;
      if (typeFilter && n.type !== typeFilter) return false;
      return true;
    });
  }, [notifications, onlyUnread, typeFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">Notifikasi</h1>
          <p className="mt-0.5 text-xs sm:text-sm text-gray-500">
            Pemberitahuan realtime jatuh tempo sertifikat, dokumen baru, dan pembaruan status
            pengajuan/order.
          </p>
        </div>

        {unreadNotifCount > 0 && (
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<CheckCheck size={15} />}
            onClick={() => void markAllNotificationsRead()}
          >
            Tandai Semua Dibaca ({unreadNotifCount})
          </Button>
        )}
      </div>

      {/* Baris Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-[var(--radius-md)] border border-[var(--border)] bg-white p-1">
          <button
            type="button"
            onClick={() => setOnlyUnread(false)}
            className={cn(
              "rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-medium cursor-pointer",
              !onlyUnread
                ? "bg-[var(--primary)] text-white"
                : "text-gray-600 hover:text-gray-900"
            )}
          >
            Semua ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setOnlyUnread(true)}
            className={cn(
              "rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-medium cursor-pointer",
              onlyUnread
                ? "bg-[var(--primary)] text-white"
                : "text-gray-600 hover:text-gray-900"
            )}
          >
            Belum Dibaca ({unreadNotifCount})
          </button>
        </div>

        <select
          aria-label="Filter jenis notifikasi"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="min-h-[38px] rounded-[var(--radius-md)] border border-gray-300 bg-white px-3 text-xs font-medium text-gray-800"
        >
          <option value="">Semua Jenis Notifikasi</option>
          {(Object.keys(TYPE_LABELS) as NotifType[]).map((t) => (
            <option key={t} value={t}>
              {TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Bell size={24} />}
          title={onlyUnread ? "Tidak ada notifikasi belum dibaca" : "Belum ada notifikasi"}
          description="Semua pengingat jatuh tempo dan pembaruan dari BKI Komersil akan muncul di halaman ini secara realtime."
        />
      ) : (
        <Card>
          <ul className="divide-y divide-[var(--border)]">
            {filtered.map((n) => {
              const unread = !n.read_at;
              return (
                <li
                  key={n.id}
                  className={cn(
                    "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 transition-colors hover:bg-[var(--brand-blue-50)]/50",
                    unread && "bg-[var(--brand-blue-50)]/40"
                  )}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-100">
                      {getNotifIcon(n.type)}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700">
                          {TYPE_LABELS[n.type]}
                        </span>
                        {unread && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)]">
                            <span className="h-2 w-2 rounded-full bg-[var(--brand-blue-500)]" />
                            <span>Baru</span>
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-gray-900">{n.title}</p>
                      {n.body && <p className="text-xs sm:text-sm text-gray-600">{n.body}</p>}
                      <p className="tabular-nums text-xs text-gray-500">
                        {formatRelativeTimeId(n.created_at, nowMs)} ·{" "}
                        {formatDateTimeWib(n.created_at)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pl-12 sm:pl-0">
                    {unread && (
                      <Button
                        variant="tertiary"
                        size="sm"
                        onClick={() => void markNotificationRead(n.id)}
                      >
                        Tandai Dibaca
                      </Button>
                    )}
                    {n.link && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          void markNotificationRead(n.id);
                          router.push(n.link!);
                        }}
                      >
                        Buka Objek
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}

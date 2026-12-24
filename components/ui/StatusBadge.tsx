import React from "react";
import {
  Archive,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ClockAlert,
  FileEdit,
  FileText,
  OctagonAlert,
  RefreshCw,
  Send,
  Shield,
  Wrench,
  XCircle,
} from "lucide-react";
import type {
  CertStatus,
  ChangeRequestStatus,
  DocCategory,
  OrderStatus,
  PortalRole,
  PoStatus,
  SubmissionStatus,
  UserStatus,
} from "@/types/database";
import { cn } from "@/lib/utils";

const CERT_STATUS_META: Record<
  CertStatus,
  { label: string; bg: string; fg: string; Icon: React.ComponentType<{ size?: number; strokeWidth?: number }>; strike?: boolean }
> = {
  AKTIF: {
    label: "Aktif",
    bg: "#E7F6EC",
    fg: "#0F7B3F",
    Icon: CheckCircle2,
  },
  AKAN_JATUH_TEMPO: {
    label: "Akan Jatuh Tempo",
    bg: "#FFF4DB",
    fg: "#9A5B00",
    Icon: ClockAlert,
  },
  KEDALUWARSA: {
    label: "Kedaluwarsa",
    bg: "#FDE8E7",
    fg: "#B42318",
    Icon: OctagonAlert,
  },
  DALAM_PERPANJANGAN: {
    label: "Dalam Perpanjangan",
    bg: "#E3EEFB",
    fg: "#0B4A9E",
    Icon: RefreshCw,
  },
  DIPERPANJANG: {
    label: "Diperpanjang",
    bg: "#EEF0F3",
    fg: "#475467",
    Icon: Archive,
  },
  DICABUT: {
    label: "Dicabut",
    bg: "#EEF0F3",
    fg: "#475467",
    Icon: Ban,
    strike: true,
  },
};

export function CertStatusBadge({
  status,
  className,
}: {
  status: CertStatus;
  className?: string;
}) {
  const meta = CERT_STATUS_META[status];
  const { Icon } = meta;
  return (
    <span
      style={{
        backgroundColor: meta.bg,
        color: meta.fg,
        borderColor: `${meta.fg}33`,
      }}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        meta.strike && "line-through decoration-1",
        className
      )}
    >
      <Icon size={13} strokeWidth={2} />
      <span>{meta.label}</span>
    </span>
  );
}

const SUBMISSION_META: Record<
  SubmissionStatus,
  { label: string; bg: string; fg: string; Icon: React.ComponentType<{ size?: number }> }
> = {
  DRAF: { label: "Draf", bg: "#EEF0F3", fg: "#475467", Icon: FileEdit },
  DIKIRIM: { label: "Dikirim", bg: "#E3EEFB", fg: "#0B4A9E", Icon: Send },
  DITINJAU: { label: "Sedang Ditinjau", bg: "#E3EEFB", fg: "#0B4A9E", Icon: Clock },
  PERLU_PERBAIKAN: { label: "Perlu Perbaikan", bg: "#FFF4DB", fg: "#9A5B00", Icon: Wrench },
  DITERIMA: { label: "Diterima", bg: "#E7F6EC", fg: "#0F7B3F", Icon: CheckCircle2 },
  DITOLAK: { label: "Ditolak", bg: "#FDE8E7", fg: "#B42318", Icon: XCircle },
};

export function SubmissionStatusBadge({ status }: { status: SubmissionStatus }) {
  const meta = SUBMISSION_META[status];
  const { Icon } = meta;
  return (
    <span
      style={{ backgroundColor: meta.bg, color: meta.fg, borderColor: `${meta.fg}33` }}
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap"
    >
      <Icon size={13} />
      <span>{meta.label}</span>
    </span>
  );
}

const ORDER_META: Record<
  OrderStatus,
  { label: string; bg: string; fg: string; Icon: React.ComponentType<{ size?: number }> }
> = {
  DITERIMA: { label: "Diterima", bg: "#E3EEFB", fg: "#0B4A9E", Icon: ClipboardCheck },
  PENJADWALAN: { label: "Penjadwalan", bg: "#E3EEFB", fg: "#0B4A9E", Icon: Clock },
  PEMERIKSAAN: { label: "Pemeriksaan / Inspeksi", bg: "#FFF4DB", fg: "#9A5B00", Icon: Wrench },
  PENERBITAN: { label: "Penerbitan Sertifikat", bg: "#E3EEFB", fg: "#0B4A9E", Icon: FileText },
  SELESAI: { label: "Selesai", bg: "#E7F6EC", fg: "#0F7B3F", Icon: CheckCircle2 },
  DIBATALKAN: { label: "Dibatalkan", bg: "#FDE8E7", fg: "#B42318", Icon: XCircle },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const meta = ORDER_META[status];
  const { Icon } = meta;
  return (
    <span
      style={{ backgroundColor: meta.bg, color: meta.fg, borderColor: `${meta.fg}33` }}
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap"
    >
      <Icon size={13} />
      <span>{meta.label}</span>
    </span>
  );
}

const ROLE_LABELS: Record<PortalRole, string> = {
  company_admin: "Admin Perusahaan",
  company_staff: "Staf",
  company_viewer: "Viewer",
};

export function RoleBadge({ role }: { role: PortalRole }) {
  const isAdmin = role === "company_admin";
  return (
    <span
      style={{
        backgroundColor: isAdmin ? "#E3EEFB" : "#EEF0F3",
        color: isAdmin ? "#0B4A9E" : "#344054",
      }}
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap"
    >
      {isAdmin && <Shield size={12} />}
      <span>{ROLE_LABELS[role]}</span>
    </span>
  );
}

export function getRoleLabel(role: PortalRole): string {
  return ROLE_LABELS[role];
}

export function UserStatusBadge({ status }: { status: UserStatus }) {
  const styles: Record<UserStatus, { label: string; bg: string; fg: string }> = {
    aktif: { label: "Aktif", bg: "#E7F6EC", fg: "#0F7B3F" },
    diundang: { label: "Diundang", bg: "#FFF4DB", fg: "#9A5B00" },
    nonaktif: { label: "Nonaktif", bg: "#EEF0F3", fg: "#475467" },
  };
  const m = styles[status];
  return (
    <span
      style={{ backgroundColor: m.bg, color: m.fg }}
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
    >
      {m.label}
    </span>
  );
}

export const DOC_CATEGORY_LABELS: Record<DocCategory, string> = {
  SERTIFIKAT: "Sertifikat Final",
  LAPORAN_PEMERIKSAAN: "Laporan Pemeriksaan",
  PO: "Purchase Order (PO)",
  LAMPIRAN: "Dokumen Pendukung",
  DIUNGGAH_CUSTOMER: "Diunggah Customer",
  LAINNYA: "Lainnya",
};

export function DocCategoryBadge({ category }: { category: DocCategory }) {
  const isCert = category === "SERTIFIKAT";
  const isCustomer = category === "DIUNGGAH_CUSTOMER";
  const isPo = category === "PO";
  return (
    <span
      style={{
        backgroundColor: isCert
          ? "#E7F6EC"
          : isPo
            ? "#FFF4DB"
            : isCustomer
              ? "#E3EEFB"
              : "#EEF0F3",
        color: isCert
          ? "#0F7B3F"
          : isPo
            ? "#9A5B00"
            : isCustomer
              ? "#0B4A9E"
              : "#344054",
      }}
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap"
    >
      <FileText size={12} />
      <span>{DOC_CATEGORY_LABELS[category]}</span>
    </span>
  );
}

export function ChangeRequestBadge({ status }: { status: ChangeRequestStatus }) {
  const map: Record<ChangeRequestStatus, { label: string; bg: string; fg: string }> = {
    MENUNGGU: { label: "Menunggu Persetujuan BKI", bg: "#FFF4DB", fg: "#9A5B00" },
    DISETUJUI: { label: "Disetujui", bg: "#E7F6EC", fg: "#0F7B3F" },
    DITOLAK: { label: "Ditolak", bg: "#FDE8E7", fg: "#B42318" },
  };
  const m = map[status];
  return (
    <span
      style={{ backgroundColor: m.bg, color: m.fg }}
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
    >
      {m.label}
    </span>
  );
}

const PO_STATUS_META: Record<
  PoStatus,
  { label: string; bg: string; fg: string; Icon: React.ComponentType<{ size?: number }> }
> = {
  MENUNGGU_PO: { label: "Menunggu PO", bg: "#FFF4DB", fg: "#9A5B00", Icon: Clock },
  PO_DIKIRIM: { label: "PO Dikirim (Verifikasi)", bg: "#E3EEFB", fg: "#0B4A9E", Icon: Send },
  PO_DIUNGGAH: { label: "PO Diunggah", bg: "#E3EEFB", fg: "#0B4A9E", Icon: Send },
  PO_TERVERIFIKASI: {
    label: "PO Terverifikasi",
    bg: "#E7F6EC",
    fg: "#0F7B3F",
    Icon: CheckCircle2,
  },
  PO_DITOLAK: { label: "PO Perlu Revisi", bg: "#FDE8E7", fg: "#B42318", Icon: XCircle },
  TANPA_PO: { label: "Tanpa PO", bg: "#EEF0F3", fg: "#475467", Icon: Ban },
};

export function PoStatusBadge({ status }: { status?: PoStatus | null }) {
  const resolved: PoStatus = status ?? "MENUNGGU_PO";
  const m = PO_STATUS_META[resolved] ?? PO_STATUS_META.MENUNGGU_PO;
  const Icon = m.Icon;
  return (
    <span
      style={{ backgroundColor: m.bg, color: m.fg }}
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap"
    >
      <Icon size={12} />
      <span>{m.label}</span>
    </span>
  );
}

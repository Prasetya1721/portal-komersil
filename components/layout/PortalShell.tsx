"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  CheckCheck,
  ChevronDown,
  ClipboardList,
  FileCheck2,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  User,
  WifiOff,
} from "lucide-react";
import { EndorserLogos, Logo } from "@/components/brand/Logo";
import { RoleBadge } from "@/components/ui/StatusBadge";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { usePortal } from "@/lib/portal-context";
import { cn, formatRelativeTimeId } from "@/lib/utils";

const DESKTOP_TABS = [
  { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/my-company", label: "My Company", Icon: Building2 },
  { href: "/sertifikat", label: "My Sertifikat", Icon: FileCheck2 },
  { href: "/dokumen", label: "My Dokumen", Icon: FolderOpen },
  { href: "/submission", label: "Submission", Icon: Send },
  { href: "/order", label: "My Order", Icon: ClipboardList },
];

const MOBILE_TABS = [
  { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/sertifikat", label: "Sertifikat", Icon: FileCheck2 },
  { href: "/dokumen", label: "Dokumen", Icon: FolderOpen },
  { href: "/submission", label: "Submission", Icon: Send },
  { href: "/lainnya", label: "Lainnya", Icon: MoreHorizontal },
];

export function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    ready,
    isSupabaseMode,
    announcementBanner,
    maintenanceMode,
    currentUser,
    company,
    parentCompany,
    subsidiaries,
    accessibleCompanies,
    isParentCompany,
    selectedCompanyId,
    setSelectedCompanyId,
    notifications,
    unreadNotifCount,
    connectionState,
    pendingExternalUpdate,
    applyPendingExternalUpdate,
    markNotificationRead,
    markAllNotificationsRead,
    refreshData,
    logout,
    nowMs,
    simulateStaffUpdateValidity,
    simulateIncomingReminderH30,
    simulateAdvanceActiveOrder,
  } = usePortal();

  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [simOpen, setSimOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ready && !currentUser) {
      router.replace("/login");
    }
  }, [ready, currentUser, router]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (userRef.current && !userRef.current.contains(target)) setUserOpen(false);
      if (simRef.current && !simRef.current.contains(target)) setSimOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  if (!ready || !currentUser) {
    return (
      <div className="min-h-dvh bg-[var(--bg-page)]">
        <div className="h-14 bg-[var(--brand-navy-900)]" />
        <PageSkeleton />
      </div>
    );
  }

  const badgeText = unreadNotifCount > 99 ? "99+" : String(unreadNotifCount);

  function isTabActive(href: string): boolean {
    if (href === "/lainnya") {
      return ["/lainnya", "/my-company", "/order", "/notifikasi", "/profil"].some((p) =>
        pathname.startsWith(p)
      );
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-page)]">
      {/* Header Navy 56px (desain.md 6.2) */}
      <header
        className="sticky top-0 z-40 border-b border-white/10 text-white no-print"
        style={{ backgroundColor: "var(--brand-navy-900)" }}
      >
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 text-white hover:text-white focus-visible:rounded-md"
          >
            <span className="hidden sm:inline-flex">
              <Logo variant="white" size="sm" showBranchTag />
            </span>
            <span className="inline-flex items-center gap-2 sm:hidden">
              <Logo variant="white" size="sm" />
              <span className="text-[11px] font-medium text-white/80">Komersil</span>
            </span>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {/* Pemilih Cakupan Induk & Anak Perusahaan */}
            {isParentCompany && (
              <div className="hidden lg:flex items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-2 py-1 text-xs">
                <Building2 size={13} className="text-sky-200 shrink-0" />
                <select
                  aria-label="Filter perusahaan (Induk dan Anak Perusahaan)"
                  value={selectedCompanyId}
                  onChange={(e) => setSelectedCompanyId(e.target.value)}
                  className="max-w-[200px] bg-transparent text-xs font-medium text-white focus:outline-none cursor-pointer"
                >
                  <option value="ALL" className="text-gray-900">
                    Semua ({accessibleCompanies.length} Perusahaan)
                  </option>
                  {accessibleCompanies.map((c) => (
                    <option key={c.id} value={c.id} className="text-gray-900">
                      {c.parent_company_id ? `Anak · ${c.name}` : `Induk · ${c.name}`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Indikator Realtime (desain.md 7.6) */}
            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-xs"
            >
              {connectionState === "live" && (
                <>
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="font-medium text-white">Live</span>
                </>
              )}
              {connectionState === "reconnecting" && (
                <>
                  <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
                  <span className="font-medium text-amber-100">Menyambung ulang…</span>
                </>
              )}
              {connectionState === "offline" && (
                <>
                  <span className="h-2 w-2 rounded-full bg-gray-400" />
                  <span className="font-medium text-gray-200 hidden sm:inline">
                    Offline (data mungkin tertunda)
                  </span>
                  <span className="font-medium text-gray-200 sm:hidden">Offline</span>
                  <button
                    type="button"
                    onClick={() => void refreshData()}
                    className="ml-1 underline text-sky-200 hover:text-white cursor-pointer"
                  >
                    Muat ulang
                  </button>
                </>
              )}
            </div>

            {/* Simulator Realtime BKI Internal (hanya muncul bila tanpa backend Supabase live) */}
            {!isSupabaseMode && (
              <div ref={simRef} className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => setSimOpen((v) => !v)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-100 hover:bg-sky-500/25 cursor-pointer"
                >
                  <Sparkles size={14} />
                  <span>Simulasi BKI</span>
                </button>
                {simOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-[var(--radius-md)] border border-gray-200 bg-white p-3 text-gray-900 shadow-[var(--shadow-md)]">
                    <p className="text-xs font-semibold text-gray-900">
                      Uji Integrasi Realtime (Internal → Portal)
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-500">
                      Simulasikan aksi staf BKI Komersil tanpa muat ulang halaman:
                    </p>
                    <div className="mt-2.5 space-y-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          simulateStaffUpdateValidity();
                          setSimOpen(false);
                        }}
                        className="w-full rounded-md border border-gray-200 px-2.5 py-2 text-left text-xs font-medium text-gray-800 hover:bg-[var(--brand-blue-50)] hover:border-[var(--brand-blue-500)] cursor-pointer"
                      >
                        1. Staf BKI perbarui masa berlaku sertifikat (&lt;3 dtk)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          simulateIncomingReminderH30();
                          setSimOpen(false);
                        }}
                        className="w-full rounded-md border border-gray-200 px-2.5 py-2 text-left text-xs font-medium text-gray-800 hover:bg-[var(--brand-blue-50)] hover:border-[var(--brand-blue-500)] cursor-pointer"
                      >
                        2. Sistem kirim Reminder H-30 ke portal
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          simulateAdvanceActiveOrder();
                          setSimOpen(false);
                        }}
                        className="w-full rounded-md border border-gray-200 px-2.5 py-2 text-left text-xs font-medium text-gray-800 hover:bg-[var(--brand-blue-50)] hover:border-[var(--brand-blue-500)] cursor-pointer"
                      >
                        3. Majukan status Order berjalan (s.d. Selesai)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Lonceng Notifikasi (desain.md 7.7) */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setUserOpen(false);
                }}
                aria-label={`Notifikasi (${unreadNotifCount} belum dibaca)`}
                className="relative inline-flex h-11 w-11 sm:h-10 sm:w-10 items-center justify-center rounded-md text-white/90 hover:bg-[var(--brand-navy-800)] hover:text-white cursor-pointer"
              >
                <Bell size={19} />
                {unreadNotifCount > 0 && (
                  <span className="tabular-nums absolute top-1.5 right-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[var(--danger)] px-1 py-0.5 text-[10px] leading-none font-bold text-white">
                    {badgeText}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-[340px] max-w-[calc(100vw-24px)] rounded-[var(--radius-md)] border border-gray-200 bg-white text-gray-900 shadow-[var(--shadow-md)]">
                  <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
                    <span className="text-sm font-semibold">Notifikasi</span>
                    {unreadNotifCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllNotificationsRead()}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
                      >
                        <CheckCheck size={13} />
                        <span>Tandai semua dibaca</span>
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
                    {notifications.slice(0, 10).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          void markNotificationRead(n.id);
                          setNotifOpen(false);
                          if (n.link) router.push(n.link);
                        }}
                        className={cn(
                          "flex w-full flex-col items-start gap-0.5 px-4 py-3 text-left transition-colors hover:bg-[var(--brand-blue-50)] cursor-pointer",
                          !n.read_at && "bg-[var(--brand-blue-50)]/60"
                        )}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-gray-900 line-clamp-1">
                            {n.title}
                          </span>
                          {!n.read_at && (
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--brand-blue-500)]" />
                          )}
                        </div>
                        {n.body && (
                          <span className="text-xs text-gray-600 line-clamp-2">{n.body}</span>
                        )}
                        <span className="mt-0.5 text-[11px] text-gray-500">
                          {formatRelativeTimeId(n.created_at, nowMs)}
                        </span>
                      </button>
                    ))}
                    {notifications.length === 0 && (
                      <p className="px-4 py-6 text-center text-xs text-gray-500">
                        Belum ada notifikasi.
                      </p>
                    )}
                  </div>

                  <div className="border-t border-gray-200 px-4 py-2.5 text-center">
                    <Link
                      href="/notifikasi"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-semibold text-[var(--primary)] hover:underline"
                    >
                      Lihat semua notifikasi
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Menu Pengguna */}
            <div ref={userRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setUserOpen((v) => !v);
                  setNotifOpen(false);
                }}
                aria-label="Menu pengguna"
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-2 rounded-md px-2.5 py-1 text-left text-xs text-white/90 hover:bg-[var(--brand-navy-800)] hover:text-white cursor-pointer"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-xs font-semibold text-white">
                  {currentUser.full_name.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden md:flex md:flex-col">
                  <span className="font-medium text-white leading-tight max-w-[140px] truncate">
                    {currentUser.full_name}
                  </span>
                  <span className="text-[11px] text-white/65 leading-tight max-w-[140px] truncate">
                    {company?.name}
                  </span>
                </span>
                <ChevronDown size={14} className="hidden sm:block text-white/70" />
              </button>

              {userOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-[var(--radius-md)] border border-gray-200 bg-white p-2 text-gray-900 shadow-[var(--shadow-md)]">
                  <div className="border-b border-gray-100 px-3 py-2.5">
                    <p className="text-sm font-semibold text-gray-900 truncate">
                      {currentUser.full_name}
                    </p>
                    <p className="text-xs text-gray-500 truncate">{currentUser.email}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <RoleBadge role={currentUser.role} />
                      {parentCompany && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 border border-amber-200">
                          Anak: {parentCompany.name}
                        </span>
                      )}
                      {isParentCompany && (
                        <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-800 border border-sky-200">
                          Induk ({subsidiaries.length} Anak)
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    <Link
                      href="/profil"
                      onClick={() => setUserOpen(false)}
                      className="flex min-h-[40px] items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-100 hover:text-gray-900"
                    >
                      <User size={15} />
                      <span>Profil &amp; Keamanan</span>
                    </Link>
                    <Link
                      href="/my-company"
                      onClick={() => setUserOpen(false)}
                      className="flex min-h-[40px] items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-100 hover:text-gray-900"
                    >
                      <Building2 size={15} />
                      <span>My Company</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setUserOpen(false);
                        void logout(false);
                      }}
                      className="flex min-h-[40px] w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
                    >
                      <LogOut size={15} />
                      <span>Keluar dari Portal</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Navigasi Tab Horizontal Desktop (desain.md 6.2) */}
        <nav
          aria-label="Navigasi utama portal"
          className="hidden md:block border-t border-white/10 bg-[var(--brand-navy-900)]"
        >
          <div className="mx-auto flex max-w-[1200px] items-center gap-1 px-4 sm:px-6 lg:px-8 overflow-x-auto">
            {DESKTOP_TABS.map(({ href, label, Icon }) => {
              const active = isTabActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex items-center gap-2 border-b-[3px] px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors",
                    active
                      ? "border-[var(--brand-blue-500)] bg-[var(--brand-navy-800)] text-white"
                      : "border-transparent text-white/75 hover:bg-[var(--brand-navy-800)]/60 hover:text-white"
                  )}
                >
                  <Icon size={16} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Banner Pengumuman / Mode Pemeliharaan (diatur melalui Konsol Dev) */}
      {maintenanceMode && (
        <div
          role="status"
          className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-900 no-print"
        >
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2">
            <span className="font-medium">
              Mode Pemeliharaan sedang aktif (pratinjau sesi Developer). Customer diarahkan ke halaman pemeliharaan.
            </span>
            <Link href="/dev" className="font-semibold underline hover:text-amber-950">
              Buka Konsol Dev
            </Link>
          </div>
        </div>
      )}

      {announcementBanner && (
        <div
          role="status"
          className="border-b border-sky-200 bg-[var(--brand-blue-50)] px-4 py-2 text-xs text-[var(--brand-navy-900)] no-print"
        >
          <div className="mx-auto max-w-[1200px] font-medium">
            {announcementBanner}
          </div>
        </div>
      )}

      {/* Banner Offline Ramah (PRD 9) */}
      {connectionState === "offline" && (
        <div
          role="status"
          className="border-b border-amber-200 bg-[var(--warning-bg)] px-4 py-2.5 text-xs text-[var(--warning)] no-print"
        >
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-medium">
              <WifiOff size={15} />
              <span>
                Koneksi internet terputus. Menampilkan data terakhir yang tersimpan di perangkat Anda.
              </span>
            </span>
            <button
              type="button"
              onClick={() => void refreshData()}
              className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>Coba sambungkan ulang</span>
            </button>
          </div>
        </div>
      )}

      {/* Banner Perubahan Data Saat Mengisi Formulir (PRD 7 & desain.md 7.6) */}
      {pendingExternalUpdate && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-[var(--brand-blue-500)]/30 bg-[var(--brand-blue-100)] px-4 py-2.5 text-xs text-[var(--brand-blue-700)] no-print"
        >
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2">
            <span className="font-medium">
              Data diperbarui oleh pengguna lain / staf BKI. Isian formulir Anda tetap aman dan tidak ditimpa.
            </span>
            <button
              type="button"
              onClick={applyPendingExternalUpdate}
              className="inline-flex items-center gap-1 rounded bg-[var(--primary)] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <RefreshCw size={12} />
              <span>Muat ulang data terbaru</span>
            </button>
          </div>
        </div>
      )}

      {/* Konten Utama (maks 1200px) */}
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-5 pb-24 sm:px-6 md:pb-10 lg:px-8">
        {children}
      </main>

      {/* Footer Resmi dengan Endorser IDSurvey & Danantara (desain.md 2.2 & 6.2) */}
      <footer
        className="mt-auto border-t border-white/10 pb-20 md:pb-0 text-white no-print"
        style={{ backgroundColor: "var(--brand-navy-900)" }}
      >
        <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-6 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <EndorserLogos variant="white" />

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/70">
            <span>© PT Biro Klasifikasi Indonesia (Persero) — Cabang Komersil Pontianak</span>
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="inline-flex items-center gap-1 text-white/85 underline hover:text-white cursor-pointer"
            >
              <Shield size={12} />
              <span>Kebijakan Privasi &amp; UU PDP</span>
            </button>
            <a href="mailto:cs@bki.co.id" className="text-white/85 underline hover:text-white">
              cs@bki.co.id
            </a>
          </div>
        </div>
      </footer>

      {/* Navigasi Bawah Mobile 5 Ikon >= 44x44px (desain.md 6.2) */}
      <nav
        aria-label="Navigasi bawah ponsel"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-[var(--border)] bg-white md:hidden no-print"
      >
        <div className="grid grid-cols-5">
          {MOBILE_TABS.map(({ href, label, Icon }) => {
            const active = isTabActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[56px] min-w-[44px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition-colors",
                  active
                    ? "text-[var(--primary)] bg-[var(--brand-blue-50)]/70"
                    : "text-gray-500 hover:text-gray-900"
                )}
              >
                <Icon size={19} strokeWidth={active ? 2.2 : 1.75} />
                <span className="truncate max-w-full">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Dialog Kebijakan Privasi & Kepatuhan UU PDP */}
      <Dialog
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        title="Kebijakan Privasi & Pelindungan Data Pribadi (UU PDP)"
        footer={
          <Button variant="primary" onClick={() => setPrivacyOpen(false)}>
            Mengerti
          </Button>
        }
      >
        <div className="space-y-3 text-xs sm:text-sm text-gray-700 leading-relaxed">
          <p>
            <strong>CertTrack Portal BKI Komersil Pontianak</strong> memproses data profil perusahaan
            serta kontak Penanggung Jawab (PIC) semata-mata untuk pemantauan masa berlaku sertifikat,
            pengiriman pengingat jatuh tempo, dan pemrosesan permohonan sertifikasi komersil.
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Isolasi Data:</strong> Setiap perusahaan hanya dapat mengakses data sertifikat,
              dokumen, dan order milik perusahaannya sendiri melalui penegakan Row Level Security (RLS).
            </li>
            <li>
              <strong>Persetujuan Kontak Reminder:</strong> Pengiriman pengingat melalui email dan
              WhatsApp mengikuti preferensi kanal yang disetujui Admin Perusahaan pada menu{" "}
              <em>My Company → Preferensi Reminder</em>.
            </li>
            <li>
              <strong>Jejak Audit:</strong> Aktivitas penting seperti login, unduhan dokumen melalui
              signed URL, pengajuan Submission, dan perubahan profil tercatat untuk keamanan bersama.
            </li>
          </ul>
        </div>
      </Dialog>
    </div>
  );
}

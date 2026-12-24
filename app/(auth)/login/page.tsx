"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, ClockAlert, Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck } from "lucide-react";
import { EndorserLogos, Logo } from "@/components/brand/Logo";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { usePortal } from "@/lib/portal-context";
import { DEMO_ACCOUNTS } from "@/lib/seed-data";
import type { PortalUser } from "@/types/database";

function LoginFormPanel() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, verifyMfaLogin, isSupabaseMode, isBridgeMode, bridgeAccounts } = usePortal();

  const previewAccounts = isBridgeMode && bridgeAccounts.length > 0 ? bridgeAccounts : DEMO_ACCOUNTS;

  const expiredSession = searchParams.get("expired") === "1";
  const activated = searchParams.get("activated") === "1";
  const nextPath = searchParams.get("next");

  const [email, setEmail] = useState(previewAccounts[0].email);
  const [password, setPassword] = useState(isSupabaseMode ? "" : previewAccounts[0].password);
  const [showPassword, setShowPassword] = useState(false);
  const [pendingMfaUser, setPendingMfaUser] = useState<PortalUser | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function redirectAfterSuccess() {
    const target =
      nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
        ? nextPath
        : "/dashboard";
    router.push(target);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const res = pendingMfaUser
      ? await verifyMfaLogin(pendingMfaUser, mfaCode)
      : await login(email, password);
    setLoading(false);

    if (res.mfaRequired && res.pendingUser) {
      setPendingMfaUser(res.pendingUser);
      setError(res.error ?? "");
      return;
    }

    if (!res.ok) {
      setError(res.error ?? "Email atau kata sandi tidak sesuai.");
      return;
    }

    redirectAfterSuccess();
  }

  async function handleQuickBridgeSwitch(acc: (typeof previewAccounts)[number]) {
    setEmail(acc.email);
    setPassword(acc.password);
    setError("");
    setPendingMfaUser(null);
    setMfaCode("");
    if (!isBridgeMode) return;
    setLoading(true);
    const res = await login(acc.email, acc.password, { demo: true });
    setLoading(false);
    if (res.mfaRequired && res.pendingUser) {
      setPendingMfaUser(res.pendingUser);
      return;
    }
    if (!res.ok) {
      setError(res.error ?? "Gagal beralih akun.");
      return;
    }
    redirectAfterSuccess();
  }

  return (
    <div className="w-full max-w-[400px]">
      <div className="mb-8 lg:hidden">
        <Logo variant="color" size="md" showBranchTag />
      </div>

      <h2 className="text-2xl font-semibold text-gray-900">Masuk</h2>
      <p className="mt-1 text-sm text-gray-500">
        Akun dibuat lewat undangan resmi BKI Komersil Pontianak.
      </p>

      {expiredSession && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-[var(--radius-md)] border border-amber-200 bg-[var(--warning-bg)] px-3.5 py-2.5 text-xs text-[var(--warning)]"
        >
          <ClockAlert size={16} className="mt-0.5 shrink-0" />
          <span>
            Sesi Anda berakhir otomatis karena tidak aktif selama 30 menit. Silakan masuk kembali.
          </span>
        </div>
      )}

      {activated && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-[var(--radius-md)] border border-emerald-200 bg-[var(--success-bg)] px-3.5 py-2.5 text-xs text-[var(--success)]"
        >
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          <span>Akun berhasil diaktifkan. Silakan masuk menggunakan kata sandi Anda.</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        {pendingMfaUser ? (
          <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--brand-blue-100)] bg-[var(--brand-blue-50)]/60 p-4">
            <div className="flex items-start gap-2 text-xs text-gray-700">
              <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[var(--primary)]" />
              <div>
                <p className="font-semibold text-gray-900">
                  Verifikasi Two-Factor Authentication (MFA)
                </p>
                <p className="mt-0.5 text-gray-600">
                  Masukkan 6 digit kode Google Authenticator atau kode cadangan untuk akun{" "}
                  <strong>{pendingMfaUser.email}</strong>.
                </p>
              </div>
            </div>
            <Input
              label="Kode Authenticator / Kode Cadangan"
              required
              autoComplete="one-time-code"
              placeholder="123456"
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
            />
            <button
              type="button"
              onClick={() => {
                setPendingMfaUser(null);
                setMfaCode("");
                setError("");
              }}
              className="text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
            >
              Ganti akun lain
            </button>
          </div>
        ) : (
          <>
            <Input
              label="Email Perusahaan"
              type="email"
              required
              autoComplete="email"
              placeholder="nama@perusahaan.co.id"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              leftIcon={<Mail size={16} />}
            />

            <Input
              label="Kata sandi"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftIcon={<Lock size={16} />}
              rightSlot={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  className="p-1.5 text-gray-500 hover:text-gray-800 cursor-pointer"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
            />
          </>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-red-200 bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs text-[var(--danger)]"
          >
            {error}
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <Link
            href="/lupa-kata-sandi"
            className="text-xs sm:text-sm font-medium text-[var(--primary)] hover:underline"
          >
            Lupa kata sandi?
          </Link>
          <Link
            href="/terima-undangan?token=INV-BKI-2026-DEMO"
            className="text-xs text-gray-500 hover:text-[var(--primary)] hover:underline"
          >
            Punya kode undangan?
          </Link>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={loading}
          loadingText="Memverifikasi…"
          className="w-full"
        >
          {pendingMfaUser ? "Verifikasi & Masuk" : "Masuk"}
        </Button>
      </form>

      {!isSupabaseMode && (
        <div className="mt-7 rounded-[var(--radius-md)] border border-[var(--border)] bg-white p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
            <KeyRound size={14} className="text-[var(--primary)]" />
            <span>Akun Pratinjau Peran &amp; Multi-Perusahaan</span>
          </div>
          <p className="mt-1 text-[11px] text-gray-500">
            {isBridgeMode
              ? "Klik akun di bawah untuk masuk langsung ke Web Database (sandi bawaan seed: bki12345):"
              : `Klik salah satu peran untuk mengisi otomatis kredensial (sandi: ${previewAccounts[0].password}):`}
          </p>
          <div className="mt-2.5 grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto">
            {previewAccounts.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => void handleQuickBridgeSwitch(acc)}
                className="flex items-center justify-between rounded-[var(--radius-sm)] border border-gray-200 px-2.5 py-1.5 text-left text-xs hover:border-[var(--brand-blue-500)] hover:bg-[var(--brand-blue-50)] transition-colors cursor-pointer"
              >
                <span className="font-medium text-gray-800 truncate">{acc.label}</span>
                <span className="ml-2 text-[11px] text-[var(--primary)] shrink-0">
                  {isBridgeMode ? "Masuk" : "Pilih"}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="mt-7 text-center text-xs text-gray-500">
        Bantuan layanan customer:{" "}
        <a href="mailto:cs@bki.co.id" className="font-medium text-[var(--primary)] hover:underline">
          cs@bki.co.id
        </a>
      </p>

      <div className="mt-4 border-t border-gray-200/80 pt-3 text-center">
        <Link
          href="/dev/login"
          className="text-[11px] font-medium text-gray-500 hover:text-gray-800 hover:underline"
        >
          Akses Pengembang &amp; Pemeliharaan Sistem (Dev)
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh bg-[var(--bg-page)]">
      {/* Panel kiri: Hero Navy BKI Komersil (desain.md 8.1) */}
      <div
        className="relative hidden lg:flex lg:w-[48%] xl:w-1/2 flex-col justify-between overflow-hidden p-12 text-white"
        style={{ backgroundColor: "var(--brand-navy-900)" }}
      >
        {/* Pola gelombang tipis 6% opacity sesuai desain.md bagian 5 */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern id="bki-wave" width="120" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M0 20 Q 30 5, 60 20 T 120 20"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#bki-wave)" />
        </svg>

        <div className="relative z-10">
          <Logo variant="white" size="lg" showBranchTag />
        </div>

        <div className="relative z-10 max-w-lg">
          <p className="inline-flex items-center rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-sky-100">
            CertTrack · BKI Cabang Komersil Pontianak
          </p>
          <h1 className="mt-4 text-[32px] leading-[40px] font-bold tracking-tight text-white">
            Pantau sertifikat BKI Komersil Anda, kapan saja.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-white/75">
            Pemantauan masa berlaku sertifikat peralatan dan instalasi secara realtime,
            pengingat jatuh tempo terukur, akses dokumen resmi, serta pengajuan
            perpanjangan dalam satu portal terpadu.
          </p>

          <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-white/15 pt-6 text-xs">
            <div>
              <dt className="text-white/60">Pembaruan Data</dt>
              <dd className="mt-1 text-sm font-semibold text-white">Realtime Live</dd>
            </div>
            <div>
              <dt className="text-white/60">Pengingat Otomatis</dt>
              <dd className="mt-1 text-sm font-semibold text-white">H-90 s.d. Jatuh Tempo</dd>
            </div>
            <div>
              <dt className="text-white/60">Keamanan Data</dt>
              <dd className="mt-1 text-sm font-semibold text-white">Isolasi per Perusahaan</dd>
            </div>
          </dl>
        </div>

        <div className="relative z-10 border-t border-white/15 pt-6">
          <EndorserLogos variant="white" />
        </div>
      </div>

      {/* Panel kanan: Formulir Masuk */}
      <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 sm:px-10 lg:px-16">
        <Suspense
          fallback={
            <div className="w-full max-w-[400px] rounded-[var(--radius-md)] border border-[var(--border)] bg-white p-8 text-center text-sm text-gray-500">
              Memuat halaman masuk…
            </div>
          }
        >
          <LoginFormPanel />
        </Suspense>
      </div>
    </div>
  );
}

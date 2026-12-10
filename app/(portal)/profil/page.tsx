"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Lock,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { RoleBadge } from "@/components/ui/StatusBadge";
import { usePortal } from "@/lib/portal-context";
import { formatDateTimeWib } from "@/lib/utils";

export default function ProfilKeamananPage() {
  const {
    currentUser,
    company,
    securityLogs,
    changePassword,
    toggleMfa,
    notifyToast,
  } = usePortal();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [pwdError, setPwdError] = useState("");
  const [pwdSaving, setPwdSaving] = useState(false);

  const [mfaSetupOpen, setMfaSetupOpen] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [mfaError, setMfaError] = useState("");
  const [mfaLoading, setMfaLoading] = useState(false);

  if (!currentUser || !company) return null;

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPwdError("");
    if (newPassword.length < 8) {
      setPwdError("Kata sandi baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError("Konfirmasi kata sandi tidak cocok.");
      return;
    }
    setPwdSaving(true);
    const res = await changePassword(newPassword);
    setPwdSaving(false);
    if (!res.ok) {
      setPwdError(res.error ?? "Gagal memperbarui kata sandi.");
      return;
    }
    setNewPassword("");
    setConfirmPassword("");
    notifyToast({
      title: "Kata sandi berhasil diperbarui",
      tone: "success",
    });
  }

  async function handleEnableMfa(e: React.FormEvent) {
    e.preventDefault();
    setMfaError("");
    setMfaLoading(true);
    const res = await toggleMfa(true, totpCode);
    setMfaLoading(false);
    if (!res.ok) {
      setMfaError(res.error ?? "Kode TOTP tidak valid.");
      return;
    }
    setTotpCode("");
    setMfaSetupOpen(false);
    notifyToast({
      title: "MFA (Autentikasi Dua Faktor) aktif",
      description: "Akun Anda kini dilindungi kode TOTP autentikator.",
      tone: "success",
    });
  }

  async function handleDisableMfa() {
    setMfaLoading(true);
    await toggleMfa(false, "");
    setMfaLoading(false);
    notifyToast({
      title: "MFA dinonaktifkan",
      tone: "info",
    });
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">
          Profil &amp; Keamanan
        </h1>
        <p className="mt-0.5 text-xs sm:text-sm text-gray-500">
          Informasi akun pengguna, pembaruan kata sandi, MFA opsional, dan riwayat keamanan sesi.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Informasi Akun */}
        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-gray-900">Informasi Akun</h2>
            <RoleBadge role={currentUser.role} />
          </CardHeader>
          <CardBody className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-gray-500">Nama Lengkap</p>
              <p className="font-semibold text-gray-900">{currentUser.full_name}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Email Login</p>
              <p className="font-medium text-gray-900">{currentUser.email}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Perusahaan Terikat (v1)</p>
              <p className="font-medium text-gray-900">
                {company.name} ({company.code})
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] bg-gray-50 p-3 text-xs text-gray-600 flex items-start gap-2">
              <Clock size={15} className="mt-0.5 shrink-0 text-[var(--primary)]" />
              <span>
                Kebijakan keamanan sesi: keluar otomatis setelah <strong>30 menit</strong> tanpa
                aktivitas dan penguncian <strong>15 menit</strong> pada percobaan gagal berulang.
              </span>
            </div>
          </CardBody>
        </Card>

        {/* Ubah Kata Sandi */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <KeyRound size={17} className="text-[var(--primary)]" />
              <h2 className="text-base font-semibold text-gray-900">Ubah Kata Sandi</h2>
            </div>
          </CardHeader>
          <CardBody>
            <form onSubmit={handlePasswordSubmit} className="space-y-4" noValidate>
              <Input
                label="Kata sandi baru"
                type={showPwd ? "text" : "password"}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                hint="Minimal 8 karakter"
                leftIcon={<Lock size={16} />}
                rightSlot={
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label="Tampilkan atau sembunyikan kata sandi"
                    className="p-1.5 text-gray-500 hover:text-gray-800 cursor-pointer"
                  >
                    {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
              />
              <Input
                label="Konfirmasi kata sandi baru"
                type={showPwd ? "text" : "password"}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                leftIcon={<Lock size={16} />}
              />
              {pwdError && (
                <p role="alert" className="text-xs text-[var(--danger)]">
                  {pwdError}
                </p>
              )}
              <Button
                type="submit"
                variant="primary"
                loading={pwdSaving}
                loadingText="Menyimpan…"
              >
                Simpan Kata Sandi
              </Button>
            </form>
          </CardBody>
        </Card>
      </div>

      {/* MFA Opsional (PRD 6.1 & 11.9) */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Smartphone size={18} className="text-[var(--primary)]" />
            <div>
              <h2 className="text-base font-semibold text-gray-900">
                Autentikasi Multi-Faktor (MFA TOTP) — Opsional
              </h2>
              <p className="text-xs text-gray-500">
                Direkomendasikan bagi Admin Perusahaan untuk perlindungan ekstra pengelolaan akses
              </p>
            </div>
          </div>
          {currentUser.mfa_enabled ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--success)]">
              <CheckCircle2 size={13} />
              <span>Aktif</span>
            </span>
          ) : (
            <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
              Belum Aktif
            </span>
          )}
        </CardHeader>
        <CardBody className="space-y-4">
          {currentUser.mfa_enabled ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs sm:text-sm text-gray-700">
                Aplikasi autentikator (Google Authenticator / Microsoft Authenticator) telah
                terhubung pada akun Anda.
              </p>
              <Button
                variant="secondary"
                size="sm"
                loading={mfaLoading}
                onClick={() => void handleDisableMfa()}
              >
                Nonaktifkan MFA
              </Button>
            </div>
          ) : !mfaSetupOpen ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs sm:text-sm text-gray-600">
                Tambahkan verifikasi kode 6 digit TOTP saat masuk ke portal perusahaan.
              </p>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<ShieldCheck size={15} />}
                onClick={() => setMfaSetupOpen(true)}
              >
                Aktifkan MFA Sekarang
              </Button>
            </div>
          ) : (
            <form
              onSubmit={handleEnableMfa}
              className="rounded-[var(--radius-md)] border border-[var(--brand-blue-100)] bg-[var(--brand-blue-50)]/50 p-4 space-y-3"
              noValidate
            >
              <p className="text-xs sm:text-sm font-semibold text-gray-900">
                Konfigurasi Aplikasi Autentikator
              </p>
              <p className="text-xs text-gray-600">
                Masukkan kunci rahasia berikut ke aplikasi autentikator Anda:{" "}
                <code className="rounded bg-white px-2 py-0.5 font-mono font-bold text-gray-900 border border-gray-200">
                  JBSW Y3DP EHPK 3PXP
                </code>
              </p>
              <div className="max-w-xs">
                <Input
                  label="Kode Verifikasi 6 Digit"
                  required
                  maxLength={6}
                  placeholder="123456"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                />
              </div>
              {mfaError && (
                <p role="alert" className="text-xs text-[var(--danger)]">
                  {mfaError}
                </p>
              )}
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setMfaSetupOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" variant="primary" size="sm" loading={mfaLoading}>
                  Verifikasi &amp; Aktifkan
                </Button>
              </div>
            </form>
          )}
        </CardBody>
      </Card>

      {/* Jejak Audit Keamanan Pengguna (PRD 9 Audit) */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <History size={17} className="text-[var(--primary)]" />
            <h2 className="text-base font-semibold text-gray-900">
              Riwayat Aktivitas Penting Akun
            </h2>
          </div>
        </CardHeader>
        <CardBody className="p-0 sm:p-0">
          {securityLogs.length === 0 ? (
            <p className="p-4 text-xs text-gray-500">Belum ada catatan aktivitas.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)] text-xs sm:text-sm">
              {securityLogs.slice(0, 10).map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div>
                    <span className="font-semibold text-gray-900">{item.action}</span>
                    <span className="text-gray-500"> — {item.detail}</span>
                  </div>
                  <span className="tabular-nums text-xs text-gray-500 shrink-0">
                    {formatDateTimeWib(item.at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

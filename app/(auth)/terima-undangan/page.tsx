"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Lock } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { usePortal } from "@/lib/portal-context";

function AcceptInvitationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { acceptInvitation, getInvitationPreview } = usePortal();

  const initialToken = searchParams.get("token") ?? "";
  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [agreedPdp, setAgreedPdp] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const preview = token ? getInvitationPreview(token.trim()) : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!token.trim()) {
      setError("Masukkan kode tautan undangan dari email BKI Komersil.");
      return;
    }
    if (password.length < 8) {
      setError("Kata sandi minimal 8 karakter.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Konfirmasi kata sandi tidak cocok.");
      return;
    }
    if (!agreedPdp) {
      setError("Setujui ketentuan pelindungan data kontak untuk melanjutkan.");
      return;
    }

    setLoading(true);
    const res = await acceptInvitation(token.trim(), password);
    setLoading(false);

    if (!res.ok) {
      setError(res.error ?? "Gagal mengaktifkan akun.");
      return;
    }

    setDone(true);
    window.setTimeout(() => {
      router.push("/dashboard");
    }, 1200);
  }

  if (done) {
    return (
      <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-white p-7 text-center shadow-[var(--shadow-sm)]">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--success-bg)] text-[var(--success)]">
          <CheckCircle2 size={24} />
        </div>
        <h1 className="text-lg font-semibold text-gray-900">Email Terverifikasi &amp; Akun Aktif</h1>
        <p className="mt-1.5 text-sm text-gray-500">
          Selamat datang di CertTrack Portal BKI Komersil. Mengarahkan ke Dashboard…
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-white p-7 shadow-[var(--shadow-sm)]">
      <h1 className="text-xl font-semibold text-gray-900">Terima Undangan Portal</h1>
      <p className="mt-1 text-sm text-gray-500">
        Tautan undangan sekali pakai berlaku 7 hari sejak dikirim oleh staf BKI Komersil.
      </p>

      {preview && (
        <div className="mt-4 rounded-[var(--radius-md)] border border-[var(--brand-blue-100)] bg-[var(--brand-blue-50)] p-3 text-xs">
          <p className="font-semibold text-gray-900">{preview.companyName}</p>
          <p className="mt-0.5 text-gray-700">
            PIC: {preview.full_name} ({preview.email})
          </p>
          {preview.expired && (
            <p className="mt-1 font-medium text-[var(--danger)]">
              Undangan ini telah melewati batas berlaku 7 hari.
            </p>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <Input
          label="Kode Undangan"
          required
          placeholder="INV-BKI-2026-DEMO"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          leftIcon={<KeyRound size={16} />}
          hint="Otomatis terisi dari tautan email undangan."
        />

        <Input
          label="Buat kata sandi baru"
          type={showPassword ? "text" : "password"}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="Minimal 8 karakter"
          leftIcon={<Lock size={16} />}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label="Tampilkan atau sembunyikan kata sandi"
              className="p-1.5 text-gray-500 hover:text-gray-800 cursor-pointer"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          }
        />

        <Input
          label="Konfirmasi kata sandi"
          type={showPassword ? "text" : "password"}
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          leftIcon={<Lock size={16} />}
        />

        <label className="flex items-start gap-2.5 text-xs text-gray-600 cursor-pointer">
          <input
            type="checkbox"
            checked={agreedPdp}
            onChange={(e) => setAgreedPdp(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-gray-300"
          />
          <span>
            Saya menyetujui penggunaan data kontak PIC untuk pengiriman pengingat jatuh tempo
            sertifikat sesuai UU Pelindungan Data Pribadi (UU PDP).
          </span>
        </label>

        {error && (
          <div
            role="alert"
            className="rounded-[var(--radius-sm)] border border-red-200 bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]"
          >
            {error}
          </div>
        )}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={loading}
          loadingText="Mengaktifkan…"
          className="w-full"
        >
          Verifikasi &amp; Aktifkan Akun
        </Button>
      </form>

      <div className="mt-5 text-center">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] hover:underline"
        >
          <ArrowLeft size={14} />
          <span>Kembali ke halaman masuk</span>
        </Link>
      </div>
    </div>
  );
}

export default function TerimaUndanganPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-page)] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Logo variant="color" size="md" showBranchTag />
        </div>
        <Suspense
          fallback={
            <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-white p-8 text-center text-sm text-gray-500">
              Memuat undangan…
            </div>
          }
        >
          <AcceptInvitationContent />
        </Suspense>
      </div>
    </div>
  );
}

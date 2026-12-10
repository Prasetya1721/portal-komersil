"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { usePortal } from "@/lib/portal-context";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { completePasswordReset } = usePortal();

  const [email, setEmail] = useState(searchParams.get("email") ?? "admin@sawitborneo.co.id");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Kata sandi baru minimal 8 karakter.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Konfirmasi kata sandi tidak cocok.");
      return;
    }
    setLoading(true);
    const res = await completePasswordReset(email, password);
    setLoading(false);
    if (!res.ok) {
      setError(res.error ?? "Gagal memperbarui kata sandi.");
      return;
    }
    setDone(true);
    window.setTimeout(() => router.push("/login?activated=1"), 1200);
  }

  if (done) {
    return (
      <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-white p-7 text-center shadow-[var(--shadow-sm)]">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--success-bg)] text-[var(--success)]">
          <CheckCircle2 size={24} />
        </div>
        <h1 className="text-lg font-semibold text-gray-900">Kata Sandi Diperbarui</h1>
        <p className="mt-1.5 text-sm text-gray-500">Mengarahkan kembali ke halaman masuk…</p>
      </div>
    );
  }

  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-white p-7 shadow-[var(--shadow-sm)]">
      <h1 className="text-xl font-semibold text-gray-900">Atur Ulang Kata Sandi</h1>
      <p className="mt-1 text-sm text-gray-500">
        Buat kata sandi baru untuk akun portal BKI Komersil Anda.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <Input
          label="Email Akun"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          leftIcon={<Mail size={16} />}
        />

        <Input
          label="Kata sandi baru"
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
          label="Konfirmasi kata sandi baru"
          type={showPassword ? "text" : "password"}
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          leftIcon={<Lock size={16} />}
        />

        {error && (
          <p role="alert" className="text-xs text-[var(--danger)]">
            {error}
          </p>
        )}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={loading}
          loadingText="Menyimpan…"
          className="w-full"
        >
          Simpan Kata Sandi Baru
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

export default function AturUlangKataSandiPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-page)] px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <Logo variant="color" size="md" showBranchTag />
        </div>
        <Suspense
          fallback={
            <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-white p-8 text-center text-sm text-gray-500">
              Memuat…
            </div>
          }
        >
          <ResetPasswordForm />
        </Suspense>
      </div>
    </div>
  );
}

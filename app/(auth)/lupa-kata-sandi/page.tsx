"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { usePortal } from "@/lib/portal-context";

export default function LupaKataSandiPage() {
  const { requestPasswordReset, isSupabaseMode } = usePortal();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const res = await requestPasswordReset(email);
    setLoading(false);
    if (!res.ok) {
      setError(res.error ?? "Terjadi kendala. Coba lagi beberapa saat.");
      return;
    }
    setSent(true);
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-page)] px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <Logo variant="color" size="md" showBranchTag />
        </div>

        {sent ? (
          <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-white p-7 text-center shadow-[var(--shadow-sm)]">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--success-bg)] text-[var(--success)]">
              <Mail size={22} />
            </div>
            <h1 className="text-lg font-semibold text-gray-900">Tautan Atur Ulang Terkirim</h1>
            <p className="mt-2 text-sm text-gray-500">
              Jika email <strong>{email}</strong> terdaftar sebagai pengguna portal, instruksi
              pengaturan ulang kata sandi telah dikirimkan.
            </p>
            {!isSupabaseMode && (
              <div className="mt-4 rounded-[var(--radius-sm)] border border-[var(--brand-blue-100)] bg-[var(--brand-blue-50)] p-3 text-xs text-gray-700">
                Mode pratinjau lokal:{" "}
                <Link
                  href={`/atur-ulang-kata-sandi?email=${encodeURIComponent(email)}`}
                  className="font-semibold text-[var(--primary)] underline"
                >
                  Buka halaman atur ulang kata sandi
                </Link>
              </div>
            )}
            <div className="mt-6">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] hover:underline"
              >
                <ArrowLeft size={14} />
                <span>Kembali ke halaman masuk</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-white p-7 shadow-[var(--shadow-sm)]">
            <h1 className="text-xl font-semibold text-gray-900">Lupa Kata Sandi</h1>
            <p className="mt-1 text-sm text-gray-500">
              Masukkan email perusahaan Anda untuk menerima tautan pengaturan ulang kata sandi.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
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
                loadingText="Mengirim…"
                className="w-full"
              >
                Kirim Tautan Atur Ulang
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
        )}
      </div>
    </div>
  );
}

"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

function sanitizeRedirectTarget(nextParam: string | null): string {
  if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
    return "/login";
  }
  if (nextParam.startsWith("/akses")) return "/login";
  return nextParam;
}

function PortalAccessGateForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!password) {
      setError("Masukkan kata sandi gerbang portal.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/portal-gate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        setError(payload?.error ?? "Kata sandi gerbang portal tidak sesuai.");
        setLoading(false);
        return;
      }
      router.push(sanitizeRedirectTarget(searchParams.get("next")));
      router.refresh();
    } catch {
      setError("Terjadi kendala jaringan. Coba lagi beberapa saat.");
      setLoading(false);
    }
  }

  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-white p-7 shadow-[var(--shadow-sm)]">
      <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--brand-blue-50)] text-[var(--primary)]">
        <ShieldCheck size={20} />
      </div>
      <h1 className="text-xl font-semibold text-gray-900">Gerbang Akses Portal</h1>
      <p className="mt-1 text-sm text-gray-500">
        Masukkan kata sandi akses portal BKI Komersil Pontianak untuk melanjutkan.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <Input
          label="Kata sandi portal"
          type={showPassword ? "text" : "password"}
          required
          autoFocus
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
          loadingText="Memverifikasi…"
          className="w-full"
        >
          Buka Portal
        </Button>
      </form>
    </div>
  );
}

export default function AksesGatePage() {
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
          <PortalAccessGateForm />
        </Suspense>
      </div>
    </div>
  );
}

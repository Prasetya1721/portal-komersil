"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, KeyRound, Lock, ShieldAlert, ShieldCheck, Terminal, User } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";

function sanitizeDevRedirect(nextParam: string | null): string {
  if (!nextParam || !nextParam.startsWith("/dev") || nextParam.startsWith("//")) {
    return "/dev";
  }
  if (nextParam.startsWith("/dev/login")) return "/dev";
  return nextParam;
}

function DevLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [accessKey, setAccessKey] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!username.trim() || !password || !accessKey.trim()) {
      setError("Masukkan user, kata sandi, dan kunci akses developer.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/dev/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
          accessKey: accessKey.trim(),
        }),
      });

      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        setError(payload?.error ?? "Autentikasi developer ditolak.");
        setLoading(false);
        return;
      }

      const target = sanitizeDevRedirect(searchParams.get("next"));
      router.push(target);
      router.refresh();
    } catch {
      setError("Gagal menghubungi layanan autentikasi terisolasi.");
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-[420px] rounded-[var(--radius-lg)] border border-slate-700/80 bg-slate-900 p-7 text-slate-100 shadow-2xl">
      <div className="mb-5 flex items-center justify-between">
        <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
          <Terminal size={13} />
          <span>Konsol Privat Terisolasi</span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
          <ShieldCheck size={13} />
          <span>Stealth Gate</span>
        </span>
      </div>

      <h1 className="text-xl font-semibold text-white">Autentikasi Developer</h1>
      <p className="mt-1 text-xs leading-relaxed text-slate-400">
        Jalur manajemen sistem privat terpisah dari portal publik untuk konfigurasi web, API,
        dan pemeliharaan.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="dev-username" className="block text-xs font-medium text-slate-200">
            User / Email Developer
          </label>
          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-3 text-slate-400">
              <User size={16} />
            </span>
            <input
              id="dev-username"
              type="text"
              autoComplete="off"
              required
              placeholder="User developer"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-[var(--radius-md)] border border-slate-700 bg-slate-950 py-2.5 pr-3 pl-9 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="dev-password" className="block text-xs font-medium text-slate-200">
            Kata Sandi Developer
          </label>
          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-3 text-slate-400">
              <Lock size={16} />
            </span>
            <input
              id="dev-password"
              type={showPassword ? "text" : "password"}
              autoComplete="off"
              required
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-[var(--radius-md)] border border-slate-700 bg-slate-950 py-2.5 pr-10 pl-9 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              className="absolute right-2.5 p-1.5 text-slate-400 hover:text-white cursor-pointer"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="dev-access-key" className="block text-xs font-medium text-slate-200">
            Kunci Akses Developer (Access Key)
          </label>
          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-3 text-slate-400">
              <KeyRound size={16} />
            </span>
            <input
              id="dev-access-key"
              type={showKey ? "text" : "password"}
              autoComplete="off"
              required
              placeholder="Kunci akses privat"
              value={accessKey}
              onChange={(e) => setAccessKey(e.target.value)}
              className="w-full rounded-[var(--radius-md)] border border-slate-700 bg-slate-950 py-2.5 pr-10 pl-9 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? "Sembunyikan kunci akses" : "Tampilkan kunci akses"}
              className="absolute right-2.5 p-1.5 text-slate-400 hover:text-white cursor-pointer"
            >
              {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-md)] border border-red-500/40 bg-red-950/60 px-3 py-2.5 text-xs text-red-200"
          >
            <ShieldAlert size={15} className="mt-0.5 shrink-0" />
            <span>{error}</span>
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
          Masuk ke Konsol
        </Button>
      </form>
    </div>
  );
}

export default function DevLoginPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-950 px-4 py-10">
      <div className="mb-6">
        <Logo variant="white" size="md" showBranchTag />
      </div>
      <Suspense
        fallback={
          <div className="w-full max-w-[420px] rounded-[var(--radius-lg)] border border-slate-800 bg-slate-900 p-8 text-center text-sm text-slate-400">
            Memuat gerbang developer…
          </div>
        }
      >
        <DevLoginForm />
      </Suspense>
    </div>
  );
}

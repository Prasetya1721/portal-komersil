"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RefreshCw, Wrench } from "lucide-react";
import { EndorserLogos, Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { usePortal } from "@/lib/portal-context";

export default function MaintenancePage() {
  const router = useRouter();
  const { runtimeConfig, reloadRuntimeConfig } = usePortal();

  const message =
    runtimeConfig?.maintenanceMessage ||
    "Portal sedang dalam pemeliharaan terjadwal oleh tim pengembang untuk sinkronisasi database. Silakan coba beberapa saat lagi.";

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-page)]">
      <header
        className="border-b border-white/10 text-white"
        style={{ backgroundColor: "var(--brand-navy-900)" }}
      >
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between px-4 sm:px-6">
          <Logo variant="white" size="sm" showBranchTag />
          <Link
            href="/dev/login"
            className="text-xs font-medium text-white/75 hover:text-white underline"
          >
            Akses Dev
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-5 py-12 text-center">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
          <Wrench size={28} />
        </div>
        <h1 className="text-2xl font-bold text-gray-900">
          Portal Sedang Dalam Pemeliharaan
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-gray-600">{message}</p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Button
            variant="primary"
            leftIcon={<RefreshCw size={15} />}
            onClick={async () => {
              await reloadRuntimeConfig();
              router.push("/dashboard");
              router.refresh();
            }}
          >
            Cek Status Portal
          </Button>
          <a
            href="mailto:cs@bki.co.id"
            className="inline-flex min-h-[40px] items-center rounded-[var(--radius-md)] border border-[var(--border)] bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Hubungi cs@bki.co.id
          </a>
        </div>
      </main>

      <footer
        className="border-t border-white/10 text-white"
        style={{ backgroundColor: "var(--brand-navy-900)" }}
      >
        <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-3 px-4 py-5 sm:flex-row sm:px-6">
          <EndorserLogos variant="white" />
          <span className="text-xs text-white/70">
            PT Biro Klasifikasi Indonesia (Persero) — Cabang Komersil Pontianak
          </span>
        </div>
      </footer>
    </div>
  );
}

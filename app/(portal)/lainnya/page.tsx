"use client";

import React from "react";
import Link from "next/link";
import {
  Bell,
  Building2,
  ChevronRight,
  ClipboardList,
  LogOut,
  User,
} from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { RoleBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import { usePortal } from "@/lib/portal-context";

export default function LainnyaPage() {
  const {
    currentUser,
    company,
    unreadNotifCount,
    logout,
  } = usePortal();

  if (!currentUser) return null;

  const menuItems = [
    {
      href: "/my-company",
      label: "My Company",
      desc: "Profil perusahaan, Account Officer BKI, preferensi reminder & pengguna",
      Icon: Building2,
    },
    {
      href: "/order",
      label: "My Order",
      desc: "Jadwal inspeksi lapangan dan progres penerbitan sertifikat",
      Icon: ClipboardList,
    },
    {
      href: "/notifikasi",
      label: `Notifikasi${unreadNotifCount > 0 ? ` (${unreadNotifCount} baru)` : ""}`,
      desc: "Pengingat jatuh tempo dan pemberitahuan realtime BKI Komersil",
      Icon: Bell,
    },
    {
      href: "/profil",
      label: "Profil & Keamanan",
      desc: "Ubah kata sandi, MFA TOTP opsional, dan log aktivitas",
      Icon: User,
    },
  ];

  return (
    <div className="space-y-5 max-w-xl mx-auto">
      <Card>
        <CardBody className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-semibold text-gray-900 truncate">
              {currentUser.full_name}
            </p>
            <p className="text-xs text-gray-500 truncate">{company?.name}</p>
          </div>
          <RoleBadge role={currentUser.role} />
        </CardBody>
      </Card>

      <Card>
        <div className="divide-y divide-[var(--border)]">
          {menuItems.map(({ href, label, desc, Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-3.5 hover:bg-[var(--brand-blue-50)]/50"
            >
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-blue-50)] text-[var(--primary)]">
                  <Icon size={18} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-gray-900">{label}</p>
                  <p className="text-xs text-gray-500">{desc}</p>
                </div>
              </div>
              <ChevronRight size={18} className="shrink-0 text-gray-400" />
            </Link>
          ))}
        </div>
      </Card>

      <Button
        variant="danger"
        size="lg"
        className="w-full"
        leftIcon={<LogOut size={16} />}
        onClick={() => void logout(false)}
      >
        Keluar dari Portal
      </Button>
    </div>
  );
}

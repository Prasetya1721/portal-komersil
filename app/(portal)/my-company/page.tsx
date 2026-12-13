"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BellRing,
  Building2,
  CheckCircle2,
  Copy,
  GitBranch,
  Mail,
  Phone,
  Plus,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { Dialog } from "@/components/ui/Dialog";
import {
  ChangeRequestBadge,
  RoleBadge,
  UserStatusBadge,
} from "@/components/ui/StatusBadge";
import { usePortal } from "@/lib/portal-context";
import { cn, formatDateTimeWib } from "@/lib/utils";
import type { PortalRole, ReminderChannel } from "@/types/database";

type CompanyTab = "profil" | "anak" | "reminder" | "pengguna";

export default function MyCompanyPage() {
  const {
    currentUser,
    company,
    parentCompany,
    subsidiaries,
    canManageSubsidiaries,
    setSelectedCompanyId,
    getCompanyCertSummary,
    companyUsers,
    changeRequests,
    createSubsidiaryCompany,
    updatePicContactWithOtp,
    proposeCompanyLegalChange,
    updateReminderPreferences,
    inviteCompanyUser,
    updateCompanyUserRole,
    toggleCompanyUserStatus,
    setFormEditing,
    notifyToast,
  } = usePortal();

  const isAdmin = currentUser?.role === "company_admin";
  const [activeTab, setActiveTab] = useState<CompanyTab>("profil");

  // Modal Ubah Kontak PIC + OTP (PRD 6.3)
  const [picModalOpen, setPicModalOpen] = useState(false);
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [picForm, setPicForm] = useState({
    pic_name: "",
    pic_title: "",
    pic_email: "",
    pic_whatsapp: "",
    backup_pic_name: "",
    backup_pic_email: "",
    backup_pic_whatsapp: "",
  });
  const [picError, setPicError] = useState("");
  const [picLoading, setPicLoading] = useState(false);

  // Modal Usulkan Perubahan Data Legal / Alamat
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalForm, setLegalForm] = useState({
    name: "",
    npwp: "",
    address: "",
    industry: "",
  });
  const [legalError, setLegalError] = useState("");
  const [legalLoading, setLegalLoading] = useState(false);

  // Preferensi Reminder (derived dari company kecuali diubah pengguna)
  const [channelsOverride, setChannelsOverride] = useState<ReminderChannel[] | null>(null);
  const [extraEmailsOverride, setExtraEmailsOverride] = useState<string[] | null>(null);
  const [newEmailInput, setNewEmailInput] = useState("");
  const [pdpConsent, setPdpConsent] = useState(true);
  const [remError, setRemError] = useState("");
  const [remSaving, setRemSaving] = useState(false);

  // Modal Undang Pengguna
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<PortalRole>("company_staff");
  const [inviteError, setInviteError] = useState("");
  const [generatedInviteToken, setGeneratedInviteToken] = useState<string | null>(null);

  // Modal Tambah Anak Perusahaan
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subForm, setSubForm] = useState({
    name: "",
    code: "",
    npwp: "",
    city: "",
    industry: "",
    address: "",
    pic_name: "",
    pic_email: "",
    pic_whatsapp: "",
  });
  const [subError, setSubError] = useState("");
  const [subSaving, setSubSaving] = useState(false);

  useEffect(() => {
    const anyModal = picModalOpen || legalModalOpen || inviteOpen || subModalOpen;
    if (!anyModal) return;
    setFormEditing(true);
    return () => setFormEditing(false);
  }, [picModalOpen, legalModalOpen, inviteOpen, subModalOpen, setFormEditing]);

  if (!company || !currentUser) return null;

  const channels = channelsOverride ?? company.reminder_channels;
  const extraEmails = extraEmailsOverride ?? company.extra_reminder_emails;

  function openPicModal() {
    if (!company) return;
    setPicForm({
      pic_name: company.pic_name ?? "",
      pic_title: company.pic_title ?? "",
      pic_email: company.pic_email ?? "",
      pic_whatsapp: company.pic_whatsapp ?? "",
      backup_pic_name: company.backup_pic_name ?? "",
      backup_pic_email: company.backup_pic_email ?? "",
      backup_pic_whatsapp: company.backup_pic_whatsapp ?? "",
    });
    setOtpStep(false);
    setOtpCode("");
    setPicError("");
    setPicModalOpen(true);
  }

  async function handlePicSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPicError("");
    if (!picForm.pic_name.trim() || !picForm.pic_email.trim()) {
      setPicError("Nama dan email PIC utama wajib diisi.");
      return;
    }
    if (!otpStep) {
      setOtpStep(true);
      notifyToast({
        title: "Kode OTP verifikasi dikirim",
        description: `Kode 6 digit dikirim ke ${picForm.pic_email}. (Pratinjau: masukkan 6 angka bebas, mis. 123456)`,
        tone: "info",
      });
      return;
    }

    setPicLoading(true);
    const res = await updatePicContactWithOtp(picForm, otpCode);
    setPicLoading(false);
    if (!res.ok) {
      setPicError(res.error ?? "Verifikasi OTP gagal.");
      return;
    }
    setPicModalOpen(false);
  }

  function openLegalModal() {
    if (!company) return;
    setLegalForm({
      name: company.name,
      npwp: company.npwp ?? "",
      address: company.address ?? "",
      industry: company.industry ?? "",
    });
    setLegalError("");
    setLegalModalOpen(true);
  }

  async function handleLegalSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLegalError("");
    if (!company) return;
    const diff: Record<string, string> = {};
    if (legalForm.name.trim() !== company.name) diff.name = legalForm.name.trim();
    if (legalForm.npwp.trim() !== (company.npwp ?? "")) diff.npwp = legalForm.npwp.trim();
    if (legalForm.address.trim() !== (company.address ?? "")) diff.address = legalForm.address.trim();
    if (legalForm.industry.trim() !== (company.industry ?? ""))
      diff.industry = legalForm.industry.trim();

    if (Object.keys(diff).length === 0) {
      setLegalError("Ubah minimal satu kolom dibandingkan data saat ini.");
      return;
    }

    setLegalLoading(true);
    const res = await proposeCompanyLegalChange(diff);
    setLegalLoading(false);
    if (!res.ok) {
      setLegalError(res.error ?? "Gagal mengirim usulan.");
      return;
    }
    setLegalModalOpen(false);
    notifyToast({
      title: "Usulan perubahan dikirim",
      description: "Data legal/alamat menunggu verifikasi dan persetujuan staf BKI Komersil.",
      tone: "success",
    });
  }

  function toggleChannel(ch: ReminderChannel) {
    if (ch === "INAPP") return; // Selalu aktif (PRD 6.6)
    setChannelsOverride(
      channels.includes(ch) ? channels.filter((c) => c !== ch) : [...channels, ch]
    );
  }

  function handleAddExtraEmail() {
    setRemError("");
    const clean = newEmailInput.trim().toLowerCase();
    if (!clean) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setRemError("Format email tambahan tidak valid.");
      return;
    }
    if (extraEmails.includes(clean)) {
      setRemError("Email sudah ada di daftar penerima tambahan.");
      return;
    }
    if (extraEmails.length >= 5) {
      setRemError("Maksimal 5 alamat email penerima tambahan.");
      return;
    }
    setExtraEmailsOverride([...extraEmails, clean]);
    setNewEmailInput("");
  }

  async function handleSaveReminderPrefs(e: React.FormEvent) {
    e.preventDefault();
    setRemError("");
    if (!pdpConsent) {
      setRemError("Setujui penggunaan data kontak untuk pengiriman reminder.");
      return;
    }
    setRemSaving(true);
    const res = await updateReminderPreferences(channels, extraEmails);
    setRemSaving(false);
    if (!res.ok) {
      setRemError(res.error ?? "Gagal menyimpan preferensi.");
      return;
    }
    setChannelsOverride(null);
    setExtraEmailsOverride(null);
    notifyToast({
      title: "Preferensi reminder disimpan",
      description: "Pengaturan kanal pengingat jatuh tempo perusahaan telah diperbarui.",
      tone: "success",
    });
  }

  async function handleInviteSubmit(e: React.FormEvent) {
    e.preventDefault();
    setInviteError("");
    const res = await inviteCompanyUser(inviteName, inviteEmail, inviteRole);
    if (!res.ok) {
      setInviteError(res.error ?? "Gagal membuat undangan.");
      return;
    }
    setGeneratedInviteToken(res.token ?? null);
    setInviteName("");
    setInviteEmail("");
    notifyToast({
      title: "Undangan pengguna dibuat",
      description: "Tautan aktivasi sekali pakai berlaku selama 7 hari.",
      tone: "success",
    });
  }

  async function handleCreateSubsidiary(e: React.FormEvent) {
    e.preventDefault();
    setSubError("");
    setSubSaving(true);
    const res = await createSubsidiaryCompany(subForm);
    setSubSaving(false);
    if (!res.ok) {
      setSubError(res.error ?? "Gagal menambahkan anak perusahaan.");
      return;
    }
    setSubModalOpen(false);
    setSubForm({
      name: "",
      code: "",
      npwp: "",
      city: "",
      industry: "",
      address: "",
      pic_name: "",
      pic_email: "",
      pic_whatsapp: "",
    });
  }

  const tabs: Array<{ id: CompanyTab; label: string; Icon: React.ComponentType<{ size?: number }> }> = [
    { id: "profil", label: "Profil Perusahaan", Icon: Building2 },
    { id: "anak", label: `Sub / Anak Perusahaan (${subsidiaries.length})`, Icon: GitBranch },
    { id: "reminder", label: "Preferensi Reminder", Icon: BellRing },
    { id: "pengguna", label: `Pengguna (${companyUsers.length})`, Icon: Users },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">My Company</h1>
        <p className="mt-0.5 text-xs sm:text-sm text-gray-500">
          Profil perusahaan, kontak PIC &amp; Account Officer BKI, pengaturan reminder, serta hak akses pengguna.
        </p>
      </div>

      {/* Sub-tab My Company */}
      <div className="flex gap-1 overflow-x-auto border-b border-[var(--border)]">
        {tabs.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={cn(
                "inline-flex min-h-[44px] items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer",
                active
                  ? "border-[var(--primary)] text-[var(--primary)]"
                  : "border-transparent text-gray-600 hover:text-gray-900"
              )}
            >
              <Icon size={16} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PROFIL PERUSAHAAN */}
      {activeTab === "profil" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <CardHeader>
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Identitas &amp; Alamat Perusahaan</h2>
                  <p className="text-xs text-gray-500">
                    Perubahan data legal menunggu persetujuan staf BKI Komersil
                  </p>
                </div>
                {isAdmin && (
                  <Button variant="secondary" size="sm" onClick={openLegalModal}>
                    Usulkan Perubahan Data
                  </Button>
                )}
              </CardHeader>
              <CardBody>
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
                  <div>
                    <dt className="text-xs text-gray-500">Nama Perusahaan</dt>
                    <dd className="mt-0.5 font-semibold text-gray-900">{company.name}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Kode Customer BKI</dt>
                    <dd className="tabular-nums mt-0.5 font-medium text-gray-900">
                      {company.code ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">NPWP</dt>
                    <dd className="tabular-nums mt-0.5 font-medium text-gray-900">
                      {company.npwp ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Bidang Usaha</dt>
                    <dd className="mt-0.5 font-medium text-gray-900">{company.industry ?? "—"}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-gray-500">Alamat Lengkap</dt>
                    <dd className="mt-0.5 font-medium text-gray-900">
                      {company.address ?? "—"}
                      {company.city ? `, ${company.city}` : ""}
                      {company.province ? `, ${company.province}` : ""}
                    </dd>
                  </div>
                </dl>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <h2 className="text-base font-semibold text-gray-900">
                    Penanggung Jawab (PIC) &amp; PIC Cadangan
                  </h2>
                  <p className="text-xs text-gray-500">
                    Perubahan kontak reminder berlaku langsung setelah verifikasi OTP
                  </p>
                </div>
                {isAdmin && (
                  <Button variant="primary" size="sm" onClick={openPicModal}>
                    Ubah Kontak PIC (OTP)
                  </Button>
                )}
              </CardHeader>
              <CardBody className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="rounded-[var(--radius-md)] border border-gray-200 p-3.5 space-y-2">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)]">
                    <UserCheck size={14} />
                    <span>PIC Utama</span>
                  </span>
                  <p className="text-sm font-semibold text-gray-900">{company.pic_name ?? "—"}</p>
                  <p className="text-xs text-gray-500">{company.pic_title ?? "PIC Perusahaan"}</p>
                  <div className="pt-1 space-y-1 text-xs text-gray-700">
                    <p className="flex items-center gap-2">
                      <Mail size={13} className="text-gray-400" />
                      <span>{company.pic_email ?? "—"}</span>
                    </p>
                    <p className="flex items-center gap-2 tabular-nums">
                      <Phone size={13} className="text-gray-400" />
                      <span>{company.pic_whatsapp ?? "—"}</span>
                    </p>
                  </div>
                </div>

                <div className="rounded-[var(--radius-md)] border border-gray-200 p-3.5 space-y-2">
                  <span className="text-xs font-semibold text-gray-600">PIC Cadangan</span>
                  <p className="text-sm font-semibold text-gray-900">
                    {company.backup_pic_name ?? "Belum diatur"}
                  </p>
                  <div className="pt-1 space-y-1 text-xs text-gray-700">
                    <p className="flex items-center gap-2">
                      <Mail size={13} className="text-gray-400" />
                      <span>{company.backup_pic_email ?? "—"}</span>
                    </p>
                    <p className="flex items-center gap-2 tabular-nums">
                      <Phone size={13} className="text-gray-400" />
                      <span>{company.backup_pic_whatsapp ?? "—"}</span>
                    </p>
                  </div>
                </div>
              </CardBody>
            </Card>

            {/* Riwayat Usulan Perubahan Data */}
            <Card>
              <CardHeader>
                <h2 className="text-sm font-semibold text-gray-900">
                  Riwayat Usulan Perubahan Data Perusahaan
                </h2>
              </CardHeader>
              <CardBody className="space-y-3">
                {changeRequests.length === 0 ? (
                  <p className="text-xs text-gray-500">Belum ada usulan perubahan data legal.</p>
                ) : (
                  changeRequests.map((cr) => (
                    <div
                      key={cr.id}
                      className="rounded-[var(--radius-md)] border border-gray-200 p-3.5 text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="tabular-nums text-gray-500">
                          Diajukan: {formatDateTimeWib(cr.created_at)}
                        </span>
                        <ChangeRequestBadge status={cr.status} />
                      </div>
                      <div className="text-gray-800 space-y-0.5">
                        {Object.entries(cr.changes).map(([field, val]) => (
                          <p key={field}>
                            <strong className="capitalize">{field}:</strong> {val}
                          </p>
                        ))}
                      </div>
                      {cr.review_note && (
                        <p className="text-gray-600 border-t border-gray-100 pt-1.5">
                          Catatan staf BKI: {cr.review_note}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </CardBody>
            </Card>
          </div>

          {/* Kartu Account Officer BKI Komersil */}
          <div className="space-y-4">
            <Card className="border-[var(--brand-blue-100)]">
              <CardHeader className="bg-[var(--brand-blue-50)]/60">
                <h2 className="text-sm font-semibold text-gray-900">Account Officer BKI Komersil</h2>
              </CardHeader>
              <CardBody className="space-y-3 text-sm">
                <div>
                  <p className="font-semibold text-gray-900">
                    {company.account_officer?.full_name ?? "Tim Layanan BKI Komersil Pontianak"}
                  </p>
                  <p className="text-xs text-gray-500">BKI Cabang Komersil Pontianak</p>
                </div>
                <div className="space-y-2 text-xs text-gray-700">
                  <a
                    href={`mailto:${company.account_officer?.email ?? "cs@bki.co.id"}`}
                    className="flex items-center gap-2 font-medium text-[var(--primary)] hover:underline"
                  >
                    <Mail size={14} />
                    <span>{company.account_officer?.email ?? "cs@bki.co.id"}</span>
                  </a>
                  {company.account_officer?.phone && (
                    <p className="flex items-center gap-2 tabular-nums">
                      <Phone size={14} className="text-gray-400" />
                      <span>{company.account_officer.phone}</span>
                    </p>
                  )}
                </div>
                <p className="border-t border-gray-100 pt-3 text-xs text-gray-500 leading-relaxed">
                  Hubungi Account Officer Anda untuk konsultasi teknis ruang lingkup pemeriksaan
                  atau penjadwalan inspeksi mendesak.
                </p>
              </CardBody>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: SUB / ANAK PERUSAHAAN */}
      {activeTab === "anak" && (
        <div className="space-y-4">
          {parentCompany && (
            <div className="rounded-[var(--radius-md)] border border-sky-200 bg-[var(--brand-blue-50)] p-4 text-xs sm:text-sm text-[var(--brand-navy-900)]">
              <p className="font-semibold">
                Status Entitas: Anak Perusahaan dari {parentCompany.name}
              </p>
              <p className="mt-1 text-gray-700">
                Akun ini hanya menampilkan sertifikat dan dokumen milik{" "}
                <strong>{company.name}</strong>, sedangkan perusahaan induk dapat memantau
                seluruh sertifikat anak perusahaannya.
              </p>
            </div>
          )}

          <Card>
            <CardHeader>
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  Daftar Sub / Anak Perusahaan
                </h2>
                <p className="text-xs text-gray-500">
                  Setiap anak perusahaan memiliki sertifikat dan akun PIC sendiri, dan seluruhnya
                  terpantau oleh perusahaan induk ({company.name}).
                </p>
              </div>
              {canManageSubsidiaries && (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus size={15} />}
                  onClick={() => {
                    setSubError("");
                    setSubModalOpen(true);
                  }}
                >
                  Tambah Anak Perusahaan
                </Button>
              )}
            </CardHeader>
            <CardBody>
              {subsidiaries.length === 0 ? (
                <p className="text-xs sm:text-sm text-gray-500">
                  {parentCompany
                    ? "Anak perusahaan tidak memiliki sub-perusahaan lanjutan."
                    : "Belum ada sub / anak perusahaan terdaftar di bawah perusahaan ini."}
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {subsidiaries.map((sub) => {
                    const stats = getCompanyCertSummary(sub.id);
                    return (
                      <div
                        key={sub.id}
                        className="rounded-[var(--radius-md)] border border-gray-200 bg-white p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-gray-900">{sub.name}</p>
                            <p className="text-xs text-gray-500">
                              {sub.code ?? "—"} · {sub.city ?? "Kalimantan Barat"}
                            </p>
                          </div>
                          <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-[var(--primary)]">
                            {stats.total} Sertifikat
                          </span>
                        </div>

                        <div className="text-xs text-gray-600 space-y-1">
                          <p>{sub.industry ?? "Sertifikasi Komersil"}</p>
                          <p>
                            PIC: <strong>{sub.pic_name ?? "—"}</strong> ({sub.pic_email ?? "—"})
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-2.5 text-xs">
                          <div className="flex gap-2">
                            <span className="text-emerald-700 font-medium">
                              {stats.aktif} Aktif
                            </span>
                            <span className="text-amber-700 font-medium">
                              {stats.expiring} Jatuh Tempo
                            </span>
                            <span className="text-red-700 font-medium">
                              {stats.expired} Kedaluwarsa
                            </span>
                          </div>
                          <Link
                            href="/sertifikat"
                            onClick={() => setSelectedCompanyId(sub.id)}
                            className="font-semibold text-[var(--primary)] hover:underline"
                          >
                            Lihat Sertifikat →
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {/* TAB 3: PREFERENSI REMINDER */}
      {activeTab === "reminder" && (
        <Card className="max-w-2xl">
          <CardHeader>
            <div>
              <h2 className="text-base font-semibold text-gray-900">Preferensi Pengingat Jatuh Tempo</h2>
              <p className="text-xs text-gray-500">
                Atur kanal penerimaan reminder dan hingga 5 alamat email penerima tambahan
              </p>
            </div>
          </CardHeader>
          <CardBody>
            <form onSubmit={handleSaveReminderPrefs} className="space-y-6" noValidate>
              <fieldset disabled={!isAdmin} className="space-y-3">
                <legend className="text-xs sm:text-sm font-semibold text-gray-800">
                  Kanal Pengingat Aktif
                </legend>

                <label className="flex items-start gap-3 rounded-[var(--radius-md)] border border-gray-200 bg-gray-50 p-3.5">
                  <input type="checkbox" checked disabled className="mt-0.5 h-4 w-4" />
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      Notifikasi Dalam Portal (In-App) — Wajib Aktif
                    </p>
                    <p className="text-xs text-gray-500">
                      Selalu muncul secara realtime pada lonceng notifikasi dan timeline sertifikat.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-3 rounded-[var(--radius-md)] border border-gray-200 p-3.5 cursor-pointer hover:bg-gray-50">
                  <input
                    type="checkbox"
                    checked={channels.includes("EMAIL")}
                    onChange={() => toggleChannel("EMAIL")}
                    className="mt-0.5 h-4 w-4"
                  />
                  <div>
                    <p className="text-sm font-medium text-gray-900">Email Transaksional Resmi</p>
                    <p className="text-xs text-gray-500">
                      Dikirim ke email PIC utama ({company.pic_email}) serta penerima tambahan.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-3 rounded-[var(--radius-md)] border border-gray-200 p-3.5 cursor-pointer hover:bg-gray-50">
                  <input
                    type="checkbox"
                    checked={channels.includes("WHATSAPP")}
                    onChange={() => toggleChannel("WHATSAPP")}
                    className="mt-0.5 h-4 w-4"
                  />
                  <div>
                    <p className="text-sm font-medium text-gray-900">WhatsApp Bisnis BKI Komersil</p>
                    <p className="text-xs text-gray-500">
                      Dikirim ke nomor WhatsApp PIC ({company.pic_whatsapp ?? "belum diatur"}) pada jam kerja 07.00–17.00 WIB.
                    </p>
                  </div>
                </label>
              </fieldset>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs sm:text-sm font-semibold text-gray-800">
                    Penerima Email Tambahan (Maks. 5)
                  </label>
                  <span className="tabular-nums text-xs text-gray-500">
                    {extraEmails.length} / 5 email
                  </span>
                </div>

                {isAdmin && (
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <Input
                        type="email"
                        placeholder="mis. hse-site@perusahaan.co.id"
                        value={newEmailInput}
                        onChange={(e) => setNewEmailInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddExtraEmail();
                          }
                        }}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleAddExtraEmail}
                      disabled={extraEmails.length >= 5}
                      leftIcon={<Plus size={15} />}
                    >
                      Tambah
                    </Button>
                  </div>
                )}

                {extraEmails.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {extraEmails.map((em) => (
                      <span
                        key={em}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-blue-100)] bg-[var(--brand-blue-50)] px-3 py-1 text-xs font-medium text-[var(--primary)]"
                      >
                        <span>{em}</span>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              setExtraEmailsOverride(extraEmails.filter((item) => item !== em))
                            }
                            aria-label={`Hapus ${em}`}
                            className="hover:text-[var(--danger)] cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-500">Belum ada email tambahan.</p>
                )}
              </div>

              <label className="flex items-start gap-2.5 rounded-[var(--radius-md)] bg-gray-50 p-3 text-xs text-gray-600">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={pdpConsent}
                  onChange={(e) => setPdpConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4"
                />
                <span>
                  Perusahaan menyetujui pemrosesan alamat email dan nomor WhatsApp di atas untuk
                  penerimaan pengingat masa berlaku sertifikat sesuai UU Pelindungan Data Pribadi.
                </span>
              </label>

              {remError && (
                <p role="alert" className="text-xs text-[var(--danger)]">
                  {remError}
                </p>
              )}

              {isAdmin ? (
                <Button
                  type="submit"
                  variant="primary"
                  loading={remSaving}
                  loadingText="Menyimpan…"
                >
                  Simpan Preferensi Reminder
                </Button>
              ) : (
                <p className="text-xs text-gray-500">
                  Hanya peran <strong>Admin Perusahaan</strong> yang dapat mengubah preferensi reminder.
                </p>
              )}
            </form>
          </CardBody>
        </Card>
      )}

      {/* TAB 3: PENGGUNA PERUSAHAAN */}
      {activeTab === "pengguna" && (
        <Card>
          <CardHeader>
            <div>
              <h2 className="text-base font-semibold text-gray-900">Pengguna Portal Perusahaan</h2>
              <p className="text-xs text-gray-500">
                Satu akun pengguna terikat eksklusif pada {company.name}
              </p>
            </div>
            {isAdmin && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<UserPlus size={15} />}
                onClick={() => {
                  setGeneratedInviteToken(null);
                  setInviteError("");
                  setInviteOpen(true);
                }}
              >
                Undang Pengguna
              </Button>
            )}
          </CardHeader>
          <CardBody className="p-0 sm:p-0">
            {/* Tabel Desktop */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border)] bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Nama &amp; Email</th>
                    <th className="px-4 py-3 font-medium">Peran</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Login Terakhir</th>
                    {isAdmin && <th className="px-5 py-3 text-right font-medium">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {companyUsers.map((u) => {
                    const isSelf = u.id === currentUser.id;
                    return (
                      <tr key={u.id} className="hover:bg-[var(--brand-blue-50)]/40">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-gray-900">
                            {u.full_name}{" "}
                            {isSelf && (
                              <span className="ml-1 text-xs font-normal text-gray-500">(Anda)</span>
                            )}
                          </p>
                          <p className="text-xs text-gray-500">{u.email}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          {isAdmin && !isSelf ? (
                            <select
                              aria-label={`Ubah peran ${u.full_name}`}
                              value={u.role}
                              onChange={(e) =>
                                void updateCompanyUserRole(u.id, e.target.value as PortalRole)
                              }
                              className="rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-800"
                            >
                              <option value="company_admin">Admin Perusahaan</option>
                              <option value="company_staff">Staf</option>
                              <option value="company_viewer">Viewer</option>
                            </select>
                          ) : (
                            <RoleBadge role={u.role} />
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <UserStatusBadge status={u.status} />
                        </td>
                        <td className="tabular-nums px-4 py-3.5 text-xs text-gray-600">
                          {formatDateTimeWib(u.last_login_at)}
                        </td>
                        {isAdmin && (
                          <td className="px-5 py-3.5 text-right">
                            {!isSelf && u.status !== "diundang" && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => void toggleCompanyUserStatus(u.id)}
                              >
                                {u.status === "nonaktif" ? "Aktifkan" : "Nonaktifkan"}
                              </Button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Kartu Bertumpuk Mobile */}
            <div className="divide-y divide-[var(--border)] md:hidden">
              {companyUsers.map((u) => {
                const isSelf = u.id === currentUser.id;
                return (
                  <div key={u.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          {u.full_name} {isSelf && "(Anda)"}
                        </p>
                        <p className="text-xs text-gray-500">{u.email}</p>
                      </div>
                      <UserStatusBadge status={u.status} />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <RoleBadge role={u.role} />
                      {isAdmin && !isSelf && u.status !== "diundang" && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void toggleCompanyUserStatus(u.id)}
                        >
                          {u.status === "nonaktif" ? "Aktifkan" : "Nonaktifkan"}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardBody>
        </Card>
      )}

      {/* DIALOG 4: TAMBAH ANAK PERUSAHAAN */}
      <Dialog
        open={subModalOpen}
        onClose={() => setSubModalOpen(false)}
        title="Tambah Sub / Anak Perusahaan"
        description="Anak perusahaan akan memiliki sertifikat sendiri dan otomatis terpantau oleh perusahaan induk."
      >
        <form onSubmit={handleCreateSubsidiary} className="space-y-3.5" noValidate>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Nama Anak Perusahaan"
              required
              placeholder="Mis. PT Sawit Borneo Plasma"
              value={subForm.name}
              onChange={(e) => setSubForm({ ...subForm, name: e.target.value })}
            />
            <Input
              label="Kode Customer (Opsional)"
              placeholder="CUST-PTK-0142-C"
              value={subForm.code}
              onChange={(e) => setSubForm({ ...subForm, code: e.target.value })}
            />
            <Input
              label="Kota / Kabupaten"
              placeholder="Kubu Raya / Pontianak"
              value={subForm.city}
              onChange={(e) => setSubForm({ ...subForm, city: e.target.value })}
            />
            <Input
              label="NPWP (Opsional)"
              value={subForm.npwp}
              onChange={(e) => setSubForm({ ...subForm, npwp: e.target.value })}
            />
          </div>
          <Input
            label="Bidang Usaha"
            placeholder="Mis. Pengolahan & Penyimpanan CPO"
            value={subForm.industry}
            onChange={(e) => setSubForm({ ...subForm, industry: e.target.value })}
          />
          <Textarea
            label="Alamat Lengkap"
            rows={2}
            value={subForm.address}
            onChange={(e) => setSubForm({ ...subForm, address: e.target.value })}
          />
          <div className="grid grid-cols-1 gap-3 border-t border-gray-200 pt-3 sm:grid-cols-3">
            <Input
              label="Nama PIC Anak"
              required
              value={subForm.pic_name}
              onChange={(e) => setSubForm({ ...subForm, pic_name: e.target.value })}
            />
            <Input
              label="Email PIC (Akun Admin)"
              type="email"
              required
              value={subForm.pic_email}
              onChange={(e) => setSubForm({ ...subForm, pic_email: e.target.value })}
            />
            <Input
              label="WhatsApp PIC"
              value={subForm.pic_whatsapp}
              onChange={(e) => setSubForm({ ...subForm, pic_whatsapp: e.target.value })}
            />
          </div>
          {subError && (
            <p role="alert" className="text-xs text-[var(--danger)]">
              {subError}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setSubModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={subSaving}>
              Simpan Anak Perusahaan
            </Button>
          </div>
        </form>
      </Dialog>

      {/* DIALOG 1: UBAH KONTAK PIC + OTP */}
      <Dialog
        open={picModalOpen}
        onClose={() => setPicModalOpen(false)}
        title="Ubah Kontak PIC Perusahaan"
        description="Perubahan email/WhatsApp reminder memerlukan verifikasi OTP 6 digit."
      >
        <form onSubmit={handlePicSubmit} className="space-y-4" noValidate>
          {!otpStep ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Nama PIC Utama"
                  required
                  value={picForm.pic_name}
                  onChange={(e) => setPicForm({ ...picForm, pic_name: e.target.value })}
                />
                <Input
                  label="Jabatan PIC"
                  value={picForm.pic_title}
                  onChange={(e) => setPicForm({ ...picForm, pic_title: e.target.value })}
                />
                <Input
                  label="Email PIC Utama"
                  type="email"
                  required
                  value={picForm.pic_email}
                  onChange={(e) => setPicForm({ ...picForm, pic_email: e.target.value })}
                />
                <Input
                  label="WhatsApp PIC Utama"
                  required
                  value={picForm.pic_whatsapp}
                  onChange={(e) => setPicForm({ ...picForm, pic_whatsapp: e.target.value })}
                />
              </div>
              <div className="border-t border-gray-200 pt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Nama PIC Cadangan"
                  value={picForm.backup_pic_name}
                  onChange={(e) => setPicForm({ ...picForm, backup_pic_name: e.target.value })}
                />
                <Input
                  label="WhatsApp PIC Cadangan"
                  value={picForm.backup_pic_whatsapp}
                  onChange={(e) => setPicForm({ ...picForm, backup_pic_whatsapp: e.target.value })}
                />
                <div className="sm:col-span-2">
                  <Input
                    label="Email PIC Cadangan"
                    type="email"
                    value={picForm.backup_pic_email}
                    onChange={(e) => setPicForm({ ...picForm, backup_pic_email: e.target.value })}
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="rounded-[var(--radius-md)] bg-[var(--brand-blue-50)] p-3 text-xs text-gray-700">
                <p className="font-semibold text-[var(--primary)] flex items-center gap-1.5">
                  <ShieldCheck size={15} />
                  <span>Verifikasi OTP Kontak Baru</span>
                </p>
                <p className="mt-1">
                  Masukkan 6 digit kode OTP yang dikirim ke <strong>{picForm.pic_email}</strong>.
                </p>
              </div>
              <Input
                label="Kode OTP (6 digit)"
                required
                maxLength={6}
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
              />
            </div>
          )}

          {picError && (
            <p role="alert" className="text-xs text-[var(--danger)]">
              {picError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => (otpStep ? setOtpStep(false) : setPicModalOpen(false))}
            >
              {otpStep ? "Kembali" : "Batal"}
            </Button>
            <Button type="submit" variant="primary" loading={picLoading}>
              {otpStep ? "Verifikasi & Simpan" : "Kirim Kode OTP"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* DIALOG 2: USULKAN PERUBAHAN DATA LEGAL */}
      <Dialog
        open={legalModalOpen}
        onClose={() => setLegalModalOpen(false)}
        title="Usulkan Perubahan Data Perusahaan"
        description="Perubahan nama legal, NPWP, atau alamat akan ditinjau oleh staf BKI Komersil."
      >
        <form onSubmit={handleLegalSubmit} className="space-y-4" noValidate>
          <Input
            label="Nama Resmi Perusahaan"
            required
            value={legalForm.name}
            onChange={(e) => setLegalForm({ ...legalForm, name: e.target.value })}
          />
          <Input
            label="NPWP"
            value={legalForm.npwp}
            onChange={(e) => setLegalForm({ ...legalForm, npwp: e.target.value })}
          />
          <Input
            label="Bidang Usaha"
            value={legalForm.industry}
            onChange={(e) => setLegalForm({ ...legalForm, industry: e.target.value })}
          />
          <Textarea
            label="Alamat Lengkap"
            value={legalForm.address}
            onChange={(e) => setLegalForm({ ...legalForm, address: e.target.value })}
          />
          {legalError && (
            <p role="alert" className="text-xs text-[var(--danger)]">
              {legalError}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setLegalModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={legalLoading}>
              Kirim Usulan
            </Button>
          </div>
        </form>
      </Dialog>

      {/* DIALOG 3: UNDANG PENGGUNA PERUSAHAAN */}
      <Dialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Undang Pengguna Perusahaan"
        description="Tautan aktivasi berlaku sekali pakai selama 7 hari."
      >
        {generatedInviteToken ? (
          <div className="space-y-4">
            <div className="rounded-[var(--radius-md)] border border-emerald-200 bg-[var(--success-bg)] p-3.5 text-xs text-[var(--success)]">
              <p className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 size={15} />
                <span>Undangan berhasil dibuat</span>
              </p>
              <p className="mt-1">
                Kode undangan: <strong className="font-mono">{generatedInviteToken}</strong>
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-gray-200 bg-gray-50 p-3 text-xs">
              <p className="text-gray-600">Tautan aktivasi:</p>
              <p className="mt-1 font-mono text-gray-900 break-all">
                /terima-undangan?token={generatedInviteToken}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<Copy size={13} />}
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      `${window.location.origin}/terima-undangan?token=${generatedInviteToken}`
                    );
                    notifyToast({ title: "Tautan undangan disalin", tone: "success" });
                  }}
                >
                  Salin Tautan
                </Button>
                <Link href={`/terima-undangan?token=${generatedInviteToken}`}>
                  <Button size="sm" variant="tertiary">
                    Buka Halaman Aktivasi
                  </Button>
                </Link>
              </div>
            </div>
            <div className="flex justify-end">
              <Button variant="primary" onClick={() => setInviteOpen(false)}>
                Selesai
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleInviteSubmit} className="space-y-4" noValidate>
            <Input
              label="Nama Lengkap"
              required
              placeholder="Mis. Hendri Saputra"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
            />
            <Input
              label="Email Perusahaan"
              type="email"
              required
              placeholder="nama@perusahaan.co.id"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
            />
            <Select
              label="Peran Akses"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as PortalRole)}
            >
              <option value="company_staff">
                Staf (Lihat sertifikat/dokumen/order &amp; buat Submission)
              </option>
              <option value="company_viewer">Viewer (Hanya lihat)</option>
              <option value="company_admin">Admin Perusahaan (Akses penuh &amp; kelola pengguna)</option>
            </Select>
            {inviteError && (
              <p role="alert" className="text-xs text-[var(--danger)]">
                {inviteError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setInviteOpen(false)}>
                Batal
              </Button>
              <Button type="submit" variant="primary">
                Kirim Undangan
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}

"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  FileCheck2,
  FileUp,
  Layers,
  Plus,
  Save,
  Send,
  Trash2,
  Wrench,
} from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { PoStatusBadge, SubmissionStatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageSkeleton } from "@/components/ui/Skeleton";
import {
  DocumentPreviewDialog,
  type PreviewDocumentState,
} from "@/components/portal/DocumentPreviewDialog";
import { usePortal } from "@/lib/portal-context";
import {
  cn,
  formatDateId,
  formatDateTimeWib,
  formatFileSize,
} from "@/lib/utils";
import type { Submission, SubmissionType } from "@/types/database";

const STEP_LABELS = [
  "Jenis Sertifikasi",
  "Data Pengajuan",
  "Unggah Dokumen",
  "Tinjau & Kirim",
];

function SubmissionContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    currentUser,
    company,
    isParentCompany,
    accessibleCompanies,
    selectedCompanyId,
    getCompanyName,
    certificateTypes,
    certificates,
    submissions,
    orders,
    documents,
    flashedIds,
    getCertificateType,
    saveSubmissionDraft,
    uploadSubmissionDocument,
    removeSubmissionDocument,
    submitSubmission,
    createSignedDocumentUrl,
    setFormEditing,
    notifyToast,
  } = usePortal();

  const isViewer = currentUser?.role === "company_viewer";
  const renewCertIdParam = searchParams.get("renew");
  const editSubIdParam = searchParams.get("edit");

  const [mode, setMode] = useState<"list" | "wizard">("list");
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [statusFilter, setStatusFilter] = useState("");

  // State Wizard 4 Langkah (PRD 6.7 & desain.md 7.8)
  const [draftId, setDraftId] = useState<string | undefined>(undefined);
  const [targetCompanyId, setTargetCompanyId] = useState<string>("");
  const [selectedTypeId, setSelectedTypeId] = useState<string>("");
  const [subType, setSubType] = useState<SubmissionType>("BARU");
  const [renewalCertId, setRenewalCertId] = useState<string>("");
  const [lockedFromCert, setLockedFromCert] = useState(false);

  const [objectDesc, setObjectDesc] = useState("");
  const [location, setLocation] = useState("");
  const [preferredDate, setPreferredDate] = useState("");
  const [fieldContactName, setFieldContactName] = useState("");
  const [fieldContactPhone, setFieldContactPhone] = useState("");
  const [poNumber, setPoNumber] = useState("");
  const [poDate, setPoDate] = useState("");
  const [dynamicFields, setDynamicFields] = useState<Record<string, string>>({});
  const [notesField, setNotesField] = useState("");

  const [savingDraft, setSavingDraft] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [wizardError, setWizardError] = useState("");
  const [previewDoc, setPreviewDoc] = useState<PreviewDocumentState | null>(null);

  // Lindungi isian formulir dari penimpaan realtime saat wizard terbuka (PRD 7)
  useEffect(() => {
    if (mode !== "wizard") return;
    setFormEditing(true);
    return () => setFormEditing(false);
  }, [mode, setFormEditing]);

  function loadSubmissionIntoWizard(sub: Submission, lockRenewal = false) {
    setDraftId(sub.id);
    setTargetCompanyId(sub.company_id);
    setSelectedTypeId(sub.certificate_type_id);
    setSubType(sub.type);
    setRenewalCertId(sub.renewal_of_certificate_id ?? "");
    setLockedFromCert(lockRenewal);
    setObjectDesc(sub.object_description ?? "");
    setLocation(sub.location ?? "");
    setPreferredDate(sub.preferred_date ?? "");
    setFieldContactName(sub.field_contact_name ?? company?.pic_name ?? "");
    setFieldContactPhone(sub.field_contact_phone ?? company?.pic_whatsapp ?? "");
    const { catatan_tambahan, nomor_po, tanggal_po, ...rest } = sub.form_data ?? {};
    setPoNumber(sub.po_number ?? nomor_po ?? "");
    setPoDate(sub.po_date ?? tanggal_po ?? "");
    setDynamicFields(rest);
    setNotesField(catatan_tambahan ?? "");
    setWizardError("");
    setStep(sub.status === "PERLU_PERBAIKAN" ? 3 : 2);
    setMode("wizard");
  }

  function startNewWizard() {
    setDraftId(undefined);
    setTargetCompanyId(
      selectedCompanyId !== "ALL" ? selectedCompanyId : (company?.id ?? "")
    );
    setSelectedTypeId(certificateTypes[0]?.id ?? "");
    setSubType("BARU");
    setRenewalCertId("");
    setLockedFromCert(false);
    setObjectDesc("");
    setLocation(
      company?.address
        ? `${company.address}${company.city ? `, ${company.city}` : ""}`
        : ""
    );
    setPreferredDate("");
    setFieldContactName(company?.pic_name ?? currentUser?.full_name ?? "");
    setFieldContactPhone(company?.pic_whatsapp ?? currentUser?.phone ?? "");
    setPoNumber("");
    setPoDate("");
    setDynamicFields({});
    setNotesField("");
    setWizardError("");
    setStep(1);
    setMode("wizard");
  }

  // Buka otomatis jika dipanggil dari tombol "Ajukan Perpanjangan" (?renew=certId) atau "?edit=subId"
  useEffect(() => {
    if (isViewer) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (renewCertIdParam) {
        const originCert = certificates.find((c) => c.id === renewCertIdParam);
        if (originCert) {
          const existingDraft = submissions.find(
            (s) =>
              s.renewal_of_certificate_id === originCert.id &&
              (s.status === "DRAF" || s.status === "PERLU_PERBAIKAN")
          );
          if (existingDraft) {
            loadSubmissionIntoWizard(existingDraft, true);
          } else {
            setDraftId(undefined);
            setTargetCompanyId(originCert.company_id);
            setSelectedTypeId(originCert.certificate_type_id);
            setSubType("PERPANJANGAN");
            setRenewalCertId(originCert.id);
            setLockedFromCert(true);
            setObjectDesc(originCert.object_description ?? "");
            setLocation(originCert.location ?? "");
            setPreferredDate("");
            setFieldContactName(company?.pic_name ?? currentUser?.full_name ?? "");
            setFieldContactPhone(company?.pic_whatsapp ?? "");
            setPoNumber("");
            setPoDate("");
            setDynamicFields({});
            setNotesField("");
            setWizardError("");
            setStep(2);
            setMode("wizard");
          }
        }
      } else if (editSubIdParam) {
        const targetSub = submissions.find((s) => s.id === editSubIdParam);
        if (
          targetSub &&
          (targetSub.status === "DRAF" || targetSub.status === "PERLU_PERBAIKAN")
        ) {
          loadSubmissionIntoWizard(targetSub, Boolean(targetSub.renewal_of_certificate_id));
        }
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renewCertIdParam, editSubIdParam, certificates.length]);

  const activeCertType = useMemo(
    () => (selectedTypeId ? getCertificateType(selectedTypeId) : undefined),
    [selectedTypeId, getCertificateType]
  );

  const currentSubmission = useMemo(
    () => (draftId ? submissions.find((s) => s.id === draftId) : undefined),
    [draftId, submissions]
  );

  const attachedDocs = useMemo(
    () => (draftId ? documents.filter((d) => d.submission_id === draftId) : []),
    [documents, draftId]
  );

  const renewableCertificatesForType = useMemo(
    () =>
      certificates.filter(
        (c) =>
          c.certificate_type_id === selectedTypeId &&
          c.status !== "DICABUT" &&
          c.status !== "DIPERPANJANG"
      ),
    [certificates, selectedTypeId]
  );

  async function persistCurrentDraft(silent = false): Promise<Submission | null> {
    setSavingDraft(true);
    const mergedFormData: Record<string, string> = { ...dynamicFields };
    if (notesField.trim()) mergedFormData.catatan_tambahan = notesField.trim();

    const res = await saveSubmissionDraft({
      id: draftId,
      company_id: targetCompanyId || undefined,
      certificate_type_id: selectedTypeId,
      type: subType,
      renewal_of_certificate_id: subType === "PERPANJANGAN" ? renewalCertId || null : null,
      object_description: objectDesc.trim(),
      location: location.trim(),
      preferred_date: preferredDate,
      field_contact_name: fieldContactName.trim(),
      field_contact_phone: fieldContactPhone.trim(),
      po_number: poNumber.trim(),
      po_date: poDate,
      form_data: mergedFormData,
    });
    setSavingDraft(false);

    if (!res.ok || !res.submission) {
      if (!silent) setWizardError(res.error ?? "Gagal menyimpan draf.");
      return null;
    }
    setDraftId(res.submission.id);
    if (!silent) {
      notifyToast({
        title: "Draf disimpan otomatis",
        description: `Nomor draf: ${res.submission.number}. Anda dapat melanjutkan kapan saja.`,
        tone: "success",
      });
    }
    return res.submission;
  }

  async function handleNextFromStep1() {
    setWizardError("");
    if (!selectedTypeId) {
      setWizardError("Pilih jenis sertifikasi terlebih dahulu.");
      return;
    }
    if (subType === "PERPANJANGAN" && !renewalCertId) {
      setWizardError("Pilih sertifikat asal yang akan diperpanjang.");
      return;
    }
    if (subType === "PERPANJANGAN" && renewalCertId && !objectDesc) {
      const cert = certificates.find((c) => c.id === renewalCertId);
      if (cert) {
        setObjectDesc(cert.object_description ?? "");
        setLocation(cert.location ?? "");
      }
    }
    await persistCurrentDraft(true);
    setStep(2);
  }

  async function handleNextFromStep2() {
    setWizardError("");
    if (!objectDesc.trim() || !location.trim()) {
      setWizardError("Objek/instalasi yang disertifikasi dan lokasi wajib diisi.");
      return;
    }
    if (!fieldContactName.trim() || !fieldContactPhone.trim()) {
      setWizardError("Nama dan nomor telepon kontak lapangan wajib diisi.");
      return;
    }
    for (const f of activeCertType?.submission_form_schema.fields ?? []) {
      if (f.required && !dynamicFields[f.key]?.trim()) {
        setWizardError(`Kolom "${f.label}" wajib diisi.`);
        return;
      }
    }
    const saved = await persistCurrentDraft(true);
    if (saved) setStep(3);
  }

  async function handleFileSelect(docKey: string, fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setWizardError("");
    const file = fileList[0];

    let targetSubId = draftId;
    if (!targetSubId) {
      const saved = await persistCurrentDraft(true);
      if (!saved) return;
      targetSubId = saved.id;
    }

    setUploadingKey(docKey);
    const res = await uploadSubmissionDocument(targetSubId, docKey, file);
    setUploadingKey(null);
    if (!res.ok) {
      setWizardError(res.error ?? "Gagal mengunggah berkas.");
      return;
    }
    notifyToast({
      title: "Berkas berhasil diunggah",
      description: `${file.name} (${formatFileSize(file.size)})`,
      tone: "success",
    });
  }

  function handleNextFromStep3() {
    setWizardError("");
    const missing = (activeCertType?.required_documents ?? []).filter(
      (req) => req.required && !attachedDocs.some((d) => d.document_key === req.key)
    );
    if (missing.length > 0) {
      setWizardError(
        `Unggah seluruh dokumen wajib terlebih dahulu: ${missing
          .map((m) => m.label)
          .join(", ")}`
      );
      return;
    }
    setStep(4);
  }

  async function handleFinalSubmit() {
    setWizardError("");
    const saved = await persistCurrentDraft(true);
    if (!saved) return;
    setSubmitting(true);
    const res = await submitSubmission(saved.id);
    setSubmitting(false);
    if (!res.ok) {
      setWizardError(res.error ?? "Gagal mengirim pengajuan.");
      return;
    }
    setMode("list");
    router.replace("/submission");
  }

  async function handlePreviewDoc(docId: string) {
    const res = await createSignedDocumentUrl(docId);
    if (res.ok && res.data) setPreviewDoc(res.data);
  }

  const filteredSubmissions = useMemo(() => {
    return submissions.filter((s) => (statusFilter ? s.status === statusFilter : true));
  }, [submissions, statusFilter]);

  // ==================== TAMPILAN WIZARD 4 LANGKAH ====================
  if (mode === "wizard") {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setMode("list");
              router.replace("/submission");
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Kembali ke Daftar Pengajuan</span>
          </button>

          <Button
            variant="secondary"
            size="sm"
            loading={savingDraft}
            loadingText="Menyimpan…"
            leftIcon={<Save size={14} />}
            onClick={() => void persistCurrentDraft(false)}
          >
            Simpan Draf
          </Button>
        </div>

        {/* Banner Catatan Perbaikan Staf BKI bila status PERLU_PERBAIKAN (PRD 6.7) */}
        {currentSubmission?.status === "PERLU_PERBAIKAN" && currentSubmission.review_note && (
          <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-amber-300 bg-[var(--warning-bg)] p-4 text-xs sm:text-sm text-[var(--warning)]">
            <Wrench size={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">
                Pengajuan {currentSubmission.number} Memerlukan Perbaikan
              </p>
              <p className="mt-1 text-gray-800">
                Catatan Staf BKI Komersil: <strong>{currentSubmission.review_note}</strong>
              </p>
              <p className="mt-1 text-xs text-gray-600">
                Perbarui isian atau unggah ulang dokumen di bawah ini tanpa perlu membuat pengajuan baru.
              </p>
            </div>
          </div>
        )}

        {/* Stepper Horizontal Desktop & Indikator Langkah Mobile (desain.md 7.8) */}
        <Card>
          <CardBody className="py-4">
            <div className="flex items-center justify-between sm:hidden">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--primary)]">
                Langkah {step} dari 4
              </span>
              <span className="text-sm font-semibold text-gray-900">
                {STEP_LABELS[step - 1]}
              </span>
            </div>

            <ol className="hidden sm:grid sm:grid-cols-4 gap-3">
              {STEP_LABELS.map((label, idx) => {
                const num = (idx + 1) as 1 | 2 | 3 | 4;
                const done = step > num;
                const active = step === num;
                return (
                  <li key={label} className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        "tabular-nums flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                        done
                          ? "bg-[var(--success)] text-white"
                          : active
                          ? "bg-[var(--primary)] text-white"
                          : "bg-gray-200 text-gray-600"
                      )}
                    >
                      {done ? <Check size={14} /> : num}
                    </span>
                    <span
                      className={cn(
                        "text-xs lg:text-sm font-medium",
                        active ? "text-gray-900 font-semibold" : "text-gray-500"
                      )}
                    >
                      {label}
                    </span>
                  </li>
                );
              })}
            </ol>
          </CardBody>
        </Card>

        {wizardError && (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-red-200 bg-[var(--danger-bg)] px-4 py-3 text-xs sm:text-sm text-[var(--danger)]"
          >
            {wizardError}
          </div>
        )}

        {/* LANGKAH 1: PILIH JENIS SERTIFIKASI & TIPE PENGAJUAN (PRD 6.7 — selalu diawali jenis sertifikasi) */}
        {step === 1 && (
          <Card>
            <CardHeader>
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  1. Pilih Jenis Sertifikasi Komersil
                </h2>
                <p className="text-xs text-gray-500">
                  Pilih layanan sertifikasi peralatan atau instalasi dari master data BKI Komersil Pontianak
                </p>
              </div>
            </CardHeader>
            <CardBody className="space-y-6">
              {isParentCompany && !lockedFromCert && (
                <Select
                  label="Perusahaan Tujuan Pengajuan (Induk / Anak Perusahaan)"
                  value={targetCompanyId || company?.id || ""}
                  onChange={(e) => setTargetCompanyId(e.target.value)}
                >
                  {accessibleCompanies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.parent_company_id ? `Anak Perusahaan · ${c.name}` : `Induk · ${c.name}`}
                    </option>
                  ))}
                </Select>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {certificateTypes.map((ct) => {
                  const selected = selectedTypeId === ct.id;
                  return (
                    <button
                      key={ct.id}
                      type="button"
                      disabled={lockedFromCert}
                      onClick={() => {
                        setSelectedTypeId(ct.id);
                        setRenewalCertId("");
                      }}
                      className={cn(
                        "flex flex-col items-start rounded-[var(--radius-md)] border p-4 text-left transition-all cursor-pointer disabled:cursor-not-allowed",
                        selected
                          ? "border-[var(--primary)] bg-[var(--brand-blue-50)]/70 ring-1 ring-[var(--primary)]"
                          : "border-gray-200 bg-white hover:border-[var(--brand-blue-500)]"
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--primary)] border border-[var(--brand-blue-100)]">
                          <Layers size={12} />
                          <span>{ct.category ?? ct.code}</span>
                        </span>
                        {ct.default_validity_months && (
                          <span className="text-[11px] text-gray-500">
                            Masa berlaku {ct.default_validity_months} bln
                          </span>
                        )}
                      </div>
                      <p className="mt-2.5 text-sm font-semibold text-gray-900">{ct.name}</p>
                      <p className="mt-1 text-xs text-gray-600 leading-relaxed">
                        {ct.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-gray-200 pt-5 space-y-4">
                <p className="text-xs sm:text-sm font-semibold text-gray-800">Tipe Permohonan</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(["BARU", "PERPANJANGAN"] as const).map((t) => (
                    <label
                      key={t}
                      className={cn(
                        "flex items-center gap-3 rounded-[var(--radius-md)] border p-3.5 cursor-pointer",
                        subType === t
                          ? "border-[var(--primary)] bg-[var(--brand-blue-50)]/60"
                          : "border-gray-200",
                        lockedFromCert && "opacity-75 cursor-not-allowed"
                      )}
                    >
                      <input
                        type="radio"
                        name="submission-type"
                        disabled={lockedFromCert}
                        checked={subType === t}
                        onChange={() => setSubType(t)}
                      />
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          {t === "BARU" ? "Pengajuan Sertifikasi Baru" : "Perpanjangan Sertifikat"}
                        </p>
                        <p className="text-xs text-gray-500">
                          {t === "BARU"
                            ? "Untuk objek, peralatan, atau instalasi baru."
                            : "Memperpanjang sertifikat eksisting yang akan/telah jatuh tempo."}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>

                {subType === "PERPANJANGAN" && (
                  <Select
                    label="Sertifikat Asal yang Diperpanjang"
                    required
                    disabled={lockedFromCert}
                    value={renewalCertId}
                    onChange={(e) => {
                      const cid = e.target.value;
                      setRenewalCertId(cid);
                      const found = certificates.find((c) => c.id === cid);
                      if (found) {
                        setObjectDesc(found.object_description ?? "");
                        setLocation(found.location ?? "");
                      }
                    }}
                  >
                    <option value="">— Pilih sertifikat —</option>
                    {renewableCertificatesForType.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.certificate_number} · {c.object_description ?? "Objek"} (s.d.{" "}
                        {formatDateId(c.valid_until)})
                      </option>
                    ))}
                  </Select>
                )}
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  variant="primary"
                  rightIcon={<ArrowRight size={15} />}
                  onClick={() => void handleNextFromStep1()}
                >
                  Lanjut ke Data Pengajuan
                </Button>
              </div>
            </CardBody>
          </Card>
        )}

        {/* LANGKAH 2: ISI FORMULIR DINAMIS SESUAI JENIS SERTIFIKASI */}
        {step === 2 && (
          <Card>
            <CardHeader>
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  2. Formulir Teknis — {activeCertType?.name}
                </h2>
                <p className="text-xs text-gray-500">
                  Lengkapi rincian objek/instalasi, lokasi pemeriksaan, dan kontak PIC lapangan
                </p>
              </div>
            </CardHeader>
            <CardBody className="space-y-4">
              {lockedFromCert && renewalCertId && (
                <div className="rounded-[var(--radius-md)] border border-[var(--brand-blue-100)] bg-[var(--brand-blue-50)] px-3.5 py-2.5 text-xs text-gray-700">
                  Perpanjangan otomatis terhubung ke sertifikat asal{" "}
                  <strong className="tabular-nums">
                    {certificates.find((c) => c.id === renewalCertId)?.certificate_number}
                  </strong>{" "}
                  (terkunci).
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Input
                    label="Objek / Instalasi / Peralatan yang Disertifikasi"
                    required
                    placeholder="Mis. Ketel Uap Takuma Unit 1 / Instalasi Penangkal Petir Gedung Utama"
                    value={objectDesc}
                    onChange={(e) => setObjectDesc(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="Lokasi Pemeriksaan / Alamat Instalasi"
                    required
                    placeholder="Alamat lengkap lokasi inspeksi di Kalimantan Barat"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </div>

                <Input
                  label="Nama Kontak Lapangan"
                  required
                  value={fieldContactName}
                  onChange={(e) => setFieldContactName(e.target.value)}
                />
                <Input
                  label="Telepon / WhatsApp Kontak Lapangan"
                  required
                  value={fieldContactPhone}
                  onChange={(e) => setFieldContactPhone(e.target.value)}
                />

                <Input
                  label="Jadwal Pemeriksaan yang Diinginkan"
                  type="date"
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  hint="Opsional — dikonfirmasi kembali oleh BKI Komersil"
                />
              </div>

              <div className="border-t border-gray-200 pt-4 space-y-3">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Purchase Order (PO) — Opsional saat Pengajuan
                  </h3>
                  <p className="mt-0.5 text-xs text-gray-500">
                    Bila nomor PO sudah tersedia, isi di bawah ini agar langsung terhubung ke alur Order BKI Komersil. Dapat pula dilengkapi nanti pada halaman My Order.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Nomor Purchase Order (PO)"
                    placeholder="Mis. PO/2026/0412"
                    value={poNumber}
                    onChange={(e) => setPoNumber(e.target.value)}
                  />
                  <Input
                    label="Tanggal PO"
                    type="date"
                    value={poDate}
                    onChange={(e) => setPoDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Field Dinamis berdasarkan certificate_types.submission_form_schema */}
              {(activeCertType?.submission_form_schema.fields?.length ?? 0) > 0 && (
                <div className="border-t border-gray-200 pt-4 space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Parameter Teknis {activeCertType?.name}
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {activeCertType?.submission_form_schema.fields?.map((field) =>
                      field.type === "select" ? (
                        <Select
                          key={field.key}
                          label={field.label}
                          required={field.required}
                          value={dynamicFields[field.key] ?? ""}
                          onChange={(e) =>
                            setDynamicFields({ ...dynamicFields, [field.key]: e.target.value })
                          }
                        >
                          <option value="">— Pilih —</option>
                          {field.options?.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </Select>
                      ) : (
                        <Input
                          key={field.key}
                          label={field.label}
                          type={field.type === "number" ? "number" : "text"}
                          required={field.required}
                          placeholder={field.placeholder}
                          value={dynamicFields[field.key] ?? ""}
                          onChange={(e) =>
                            setDynamicFields({ ...dynamicFields, [field.key]: e.target.value })
                          }
                        />
                      )
                    )}
                  </div>
                </div>
              )}

              <Textarea
                label="Catatan Tambahan untuk Tim Pemeriksa BKI"
                placeholder="Mis. kesiapan akses area kerja, prosedur APD khusus lokasi, dsb."
                value={notesField}
                onChange={(e) => setNotesField(e.target.value)}
              />

              {(() => {
                const uploadedPo = attachedDocs.find((d) => d.document_key === "dokumen_po");
                const isUploadingPo = uploadingKey === "dokumen_po";
                return (
                  <div
                    className={cn(
                      "rounded-[var(--radius-md)] border p-4",
                      uploadedPo ? "border-emerald-200 bg-[var(--success-bg)]/35" : "border-dashed border-gray-300 bg-gray-50/50"
                    )}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-gray-900">
                            Dokumen Purchase Order (PO)
                          </span>
                          <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                            Opsional · Bisa menyusul di Order
                          </span>
                        </div>
                        <p className="text-xs text-gray-500">
                          Unggah berkas PO bertanda tangan/stempel perusahaan jika sudah diterbitkan.
                        </p>
                      </div>

                      <label className="inline-flex shrink-0 cursor-pointer">
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                          className="sr-only"
                          onChange={(e) => void handleFileSelect("dokumen_po", e.target.files)}
                        />
                        <span className="inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-md)] border border-gray-300 bg-white px-3.5 py-2 text-xs font-medium text-gray-800 hover:bg-gray-50">
                          <FileUp size={15} className="text-[var(--primary)]" />
                          <span>
                            {isUploadingPo
                              ? "Mengunggah…"
                              : uploadedPo
                              ? "Ganti Berkas PO"
                              : "Unggah PO"}
                          </span>
                        </span>
                      </label>
                    </div>

                    {uploadedPo && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-gray-200 bg-white px-3 py-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 size={15} className="shrink-0 text-[var(--success)]" />
                          <span className="truncate font-medium text-gray-900">
                            {uploadedPo.file_name}
                          </span>
                          <span className="tabular-nums text-gray-500 shrink-0">
                            ({formatFileSize(uploadedPo.size_bytes)})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handlePreviewDoc(uploadedPo.id)}
                            className="inline-flex items-center gap-1 font-medium text-[var(--primary)] hover:underline cursor-pointer"
                          >
                            <Eye size={13} />
                            <span>Pratinjau</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeSubmissionDocument(uploadedPo.id)}
                            className="inline-flex items-center gap-1 font-medium text-[var(--danger)] hover:underline cursor-pointer"
                          >
                            <Trash2 size={13} />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-4">
                <Button
                  variant="secondary"
                  disabled={lockedFromCert}
                  leftIcon={<ArrowLeft size={15} />}
                  onClick={() => setStep(1)}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="primary"
                  rightIcon={<ArrowRight size={15} />}
                  onClick={() => void handleNextFromStep2()}
                >
                  Simpan &amp; Lanjut Unggah Dokumen
                </Button>
              </div>
            </CardBody>
          </Card>
        )}

        {/* LANGKAH 3: UNGGAH DOKUMEN WAJIB (maks 20 MB/file, PDF/JPG/PNG) */}
        {step === 3 && (
          <Card>
            <CardHeader>
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  3. Unggah Dokumen Persyaratan
                </h2>
                <p className="text-xs text-gray-500">
                  Format yang didukung: PDF, JPG, PNG · Ukuran maksimum 20 MB per berkas
                </p>
              </div>
            </CardHeader>
            <CardBody className="space-y-4">
              {(activeCertType?.required_documents ?? []).map((req) => {
                const uploaded = attachedDocs.find((d) => d.document_key === req.key);
                const isUploading = uploadingKey === req.key;

                return (
                  <div
                    key={req.key}
                    className={cn(
                      "rounded-[var(--radius-md)] border p-4",
                      uploaded ? "border-emerald-200 bg-[var(--success-bg)]/35" : "border-gray-200"
                    )}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-gray-900">{req.label}</span>
                          {req.required ? (
                            <span className="rounded bg-[var(--danger-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--danger)]">
                              Wajib
                            </span>
                          ) : (
                            <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                              Opsional
                            </span>
                          )}
                        </div>
                        {req.description && (
                          <p className="text-xs text-gray-500">{req.description}</p>
                        )}
                      </div>

                      <label className="inline-flex shrink-0 cursor-pointer">
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                          className="sr-only"
                          onChange={(e) => void handleFileSelect(req.key, e.target.files)}
                        />
                        <span className="inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-md)] border border-gray-300 bg-white px-3.5 py-2 text-xs font-medium text-gray-800 hover:bg-gray-50">
                          <FileUp size={15} className="text-[var(--primary)]" />
                          <span>
                            {isUploading
                              ? "Mengunggah…"
                              : uploaded
                              ? "Ganti Berkas"
                              : "Pilih Berkas"}
                          </span>
                        </span>
                      </label>
                    </div>

                    {uploaded && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-gray-200 bg-white px-3 py-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 size={15} className="shrink-0 text-[var(--success)]" />
                          <span className="truncate font-medium text-gray-900">
                            {uploaded.file_name}
                          </span>
                          <span className="tabular-nums text-gray-500 shrink-0">
                            ({formatFileSize(uploaded.size_bytes)})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handlePreviewDoc(uploaded.id)}
                            className="inline-flex items-center gap-1 font-medium text-[var(--primary)] hover:underline cursor-pointer"
                          >
                            <Eye size={13} />
                            <span>Pratinjau</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeSubmissionDocument(uploaded.id)}
                            className="inline-flex items-center gap-1 font-medium text-[var(--danger)] hover:underline cursor-pointer"
                          >
                            <Trash2 size={13} />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {(() => {
                const uploadedPo = attachedDocs.find((d) => d.document_key === "dokumen_po");
                const isUploadingPo = uploadingKey === "dokumen_po";
                return (
                  <div
                    className={cn(
                      "rounded-[var(--radius-md)] border p-4",
                      uploadedPo ? "border-emerald-200 bg-[var(--success-bg)]/35" : "border-dashed border-gray-300 bg-gray-50/50"
                    )}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-gray-900">
                            Dokumen Purchase Order (PO)
                          </span>
                          <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                            Opsional · Bisa menyusul di Order
                          </span>
                        </div>
                        <p className="text-xs text-gray-500">
                          Unggah berkas PO bertanda tangan/stempel perusahaan jika sudah diterbitkan.
                        </p>
                      </div>

                      <label className="inline-flex shrink-0 cursor-pointer">
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                          className="sr-only"
                          onChange={(e) => void handleFileSelect("dokumen_po", e.target.files)}
                        />
                        <span className="inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-md)] border border-gray-300 bg-white px-3.5 py-2 text-xs font-medium text-gray-800 hover:bg-gray-50">
                          <FileUp size={15} className="text-[var(--primary)]" />
                          <span>
                            {isUploadingPo
                              ? "Mengunggah…"
                              : uploadedPo
                              ? "Ganti Berkas PO"
                              : "Unggah PO"}
                          </span>
                        </span>
                      </label>
                    </div>

                    {uploadedPo && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-gray-200 bg-white px-3 py-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 size={15} className="shrink-0 text-[var(--success)]" />
                          <span className="truncate font-medium text-gray-900">
                            {uploadedPo.file_name}
                          </span>
                          <span className="tabular-nums text-gray-500 shrink-0">
                            ({formatFileSize(uploadedPo.size_bytes)})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handlePreviewDoc(uploadedPo.id)}
                            className="inline-flex items-center gap-1 font-medium text-[var(--primary)] hover:underline cursor-pointer"
                          >
                            <Eye size={13} />
                            <span>Pratinjau</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeSubmissionDocument(uploadedPo.id)}
                            className="inline-flex items-center gap-1 font-medium text-[var(--danger)] hover:underline cursor-pointer"
                          >
                            <Trash2 size={13} />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-4">
                <Button
                  variant="secondary"
                  leftIcon={<ArrowLeft size={15} />}
                  onClick={() => setStep(2)}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="primary"
                  rightIcon={<ArrowRight size={15} />}
                  onClick={handleNextFromStep3}
                >
                  Lanjut ke Tinjau &amp; Kirim
                </Button>
              </div>
            </CardBody>
          </Card>
        )}

        {/* LANGKAH 4: TINJAU & KIRIM SUBMISSION */}
        {step === 4 && (
          <Card>
            <CardHeader>
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  4. Tinjau &amp; Kirim Pengajuan
                </h2>
                <p className="text-xs text-gray-500">
                  Periksa kembali data sebelum dikirim ke tim BKI Cabang Komersil Pontianak
                </p>
              </div>
            </CardHeader>
            <CardBody className="space-y-5">
              <dl className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 text-sm rounded-[var(--radius-md)] border border-gray-200 bg-gray-50/70 p-4">
                <div>
                  <dt className="text-xs text-gray-500">Nomor Pengajuan</dt>
                  <dd className="tabular-nums font-semibold text-gray-900">
                    {currentSubmission?.number ?? "Dibuat saat dikirim"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Jenis &amp; Tipe</dt>
                  <dd className="font-semibold text-gray-900">
                    {activeCertType?.name} ({subType})
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-gray-500">Objek / Instalasi</dt>
                  <dd className="font-medium text-gray-900">{objectDesc}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-gray-500">Lokasi Pemeriksaan</dt>
                  <dd className="font-medium text-gray-900">{location}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Kontak Lapangan</dt>
                  <dd className="font-medium text-gray-900">
                    {fieldContactName} ({fieldContactPhone})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Jadwal Diinginkan</dt>
                  <dd className="tabular-nums font-medium text-gray-900">
                    {preferredDate ? formatDateId(preferredDate) : "Menyesuaikan jadwal BKI"}
                  </dd>
                </div>
                {(poNumber.trim() || poDate) && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-gray-500">Referensi Purchase Order (PO)</dt>
                    <dd className="tabular-nums font-medium text-gray-900">
                      {poNumber.trim() || "—"}
                      {poDate ? ` · Tanggal ${formatDateId(poDate)}` : ""}
                    </dd>
                  </div>
                )}
                {Object.entries(dynamicFields).map(([k, v]) =>
                  v ? (
                    <div key={k}>
                      <dt className="text-xs text-gray-500 capitalize">{k.replace(/_/g, " ")}</dt>
                      <dd className="font-medium text-gray-900">{v}</dd>
                    </div>
                  ) : null
                )}
              </dl>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Lampiran Dokumen ({attachedDocs.length})
                </h3>
                <ul className="mt-2 divide-y divide-gray-100 rounded-[var(--radius-md)] border border-gray-200">
                  {attachedDocs.map((d) => (
                    <li
                      key={d.id}
                      className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-medium text-gray-900">{d.file_name}</span>
                      <span className="tabular-nums text-gray-500">
                        {formatFileSize(d.size_bytes)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {(() => {
                const uploadedPo = attachedDocs.find((d) => d.document_key === "dokumen_po");
                const isUploadingPo = uploadingKey === "dokumen_po";
                return (
                  <div
                    className={cn(
                      "rounded-[var(--radius-md)] border p-4",
                      uploadedPo ? "border-emerald-200 bg-[var(--success-bg)]/35" : "border-dashed border-gray-300 bg-gray-50/50"
                    )}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-gray-900">
                            Dokumen Purchase Order (PO)
                          </span>
                          <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                            Opsional · Bisa menyusul di Order
                          </span>
                        </div>
                        <p className="text-xs text-gray-500">
                          Unggah berkas PO bertanda tangan/stempel perusahaan jika sudah diterbitkan.
                        </p>
                      </div>

                      <label className="inline-flex shrink-0 cursor-pointer">
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                          className="sr-only"
                          onChange={(e) => void handleFileSelect("dokumen_po", e.target.files)}
                        />
                        <span className="inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-md)] border border-gray-300 bg-white px-3.5 py-2 text-xs font-medium text-gray-800 hover:bg-gray-50">
                          <FileUp size={15} className="text-[var(--primary)]" />
                          <span>
                            {isUploadingPo
                              ? "Mengunggah…"
                              : uploadedPo
                              ? "Ganti Berkas PO"
                              : "Unggah PO"}
                          </span>
                        </span>
                      </label>
                    </div>

                    {uploadedPo && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-gray-200 bg-white px-3 py-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 size={15} className="shrink-0 text-[var(--success)]" />
                          <span className="truncate font-medium text-gray-900">
                            {uploadedPo.file_name}
                          </span>
                          <span className="tabular-nums text-gray-500 shrink-0">
                            ({formatFileSize(uploadedPo.size_bytes)})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handlePreviewDoc(uploadedPo.id)}
                            className="inline-flex items-center gap-1 font-medium text-[var(--primary)] hover:underline cursor-pointer"
                          >
                            <Eye size={13} />
                            <span>Pratinjau</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeSubmissionDocument(uploadedPo.id)}
                            className="inline-flex items-center gap-1 font-medium text-[var(--danger)] hover:underline cursor-pointer"
                          >
                            <Trash2 size={13} />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-4">
                <Button
                  variant="secondary"
                  leftIcon={<ArrowLeft size={15} />}
                  onClick={() => setStep(3)}
                >
                  Kembali ke Dokumen
                </Button>
                <Button
                  variant="primary"
                  size="lg"
                  loading={submitting}
                  loadingText="Mengirim Pengajuan…"
                  leftIcon={<Send size={15} />}
                  onClick={() => void handleFinalSubmit()}
                >
                  Kirim Pengajuan ke BKI Komersil
                </Button>
              </div>
            </CardBody>
          </Card>
        )}

        <DocumentPreviewDialog preview={previewDoc} onClose={() => setPreviewDoc(null)} />
      </div>
    );
  }

  // ==================== TAMPILAN DAFTAR SUBMISSION ====================
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">Submission</h1>
          <p className="mt-0.5 text-xs sm:text-sm text-gray-500">
            Ajukan sertifikasi baru atau perpanjangan sertifikat komersil dan pantau proses peninjauan.
          </p>
        </div>

        {!isViewer && (
          <Button
            variant="primary"
            leftIcon={<Plus size={16} />}
            onClick={startNewWizard}
          >
            Buat Pengajuan Baru
          </Button>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <select
          aria-label="Filter status pengajuan"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-[38px] rounded-[var(--radius-md)] border border-gray-300 bg-white px-3 text-xs font-medium text-gray-800"
        >
          <option value="">Semua Status Submission</option>
          <option value="DRAF">Draf</option>
          <option value="DIKIRIM">Dikirim</option>
          <option value="DITINJAU">Sedang Ditinjau</option>
          <option value="PERLU_PERBAIKAN">Perlu Perbaikan</option>
          <option value="DITERIMA">Diterima (Menjadi Order)</option>
          <option value="DITOLAK">Ditolak</option>
        </select>
      </div>

      {filteredSubmissions.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 size={24} />}
          title="Belum ada pengajuan (Submission)"
          description="Mulai pengajuan baru dengan memilih jenis sertifikasi peralatan atau instalasi perusahaan Anda."
          action={
            !isViewer ? (
              <Button variant="primary" size="sm" onClick={startNewWizard}>
                Buat Pengajuan Pertama
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredSubmissions.map((sub) => {
            const ct = getCertificateType(sub.certificate_type_id);
            const originCert = sub.renewal_of_certificate_id
              ? certificates.find((c) => c.id === sub.renewal_of_certificate_id)
              : undefined;
            const linkedOrder = orders.find((o) => o.submission_id === sub.id);
            const linkedCert = linkedOrder?.resulting_certificate_id
              ? certificates.find((c) => c.id === linkedOrder.resulting_certificate_id)
              : undefined;
            const poNumberDisplay =
              linkedOrder?.po_number ?? sub.po_number ?? sub.form_data?.nomor_po ?? null;
            const hasPoAttached = documents.some(
              (d) =>
                (d.submission_id === sub.id || (linkedOrder && d.order_id === linkedOrder.id)) &&
                (d.category === "PO" ||
                  d.document_key === "dokumen_po" ||
                  /po|purchase/i.test(d.file_name))
            );
            const derivedPoStatus =
              linkedOrder?.po_status ??
              (poNumberDisplay || hasPoAttached ? "PO_DIKIRIM" : "MENUNGGU_PO");
            const canEdit =
              !isViewer && (sub.status === "DRAF" || sub.status === "PERLU_PERBAIKAN");

            const pipelineSteps = [
              {
                label: "Permintaan",
                done: sub.status !== "DRAF",
                active: sub.status === "DIKIRIM" || sub.status === "DITINJAU" || sub.status === "PERLU_PERBAIKAN",
              },
              {
                label: "PO",
                done: derivedPoStatus === "PO_TERVERIFIKASI" || Boolean(poNumberDisplay) || hasPoAttached,
                active: Boolean(linkedOrder) && derivedPoStatus === "MENUNGGU_PO",
              },
              {
                label: "Order",
                done: Boolean(linkedOrder && linkedOrder.status !== "DITERIMA"),
                active: Boolean(linkedOrder && linkedOrder.status !== "SELESAI"),
              },
              {
                label: "Sertifikat",
                done: Boolean(linkedCert),
                active: Boolean(linkedOrder && linkedOrder.status === "PENERBITAN"),
              },
            ];

            return (
              <Card
                key={sub.id}
                className={cn(
                  sub.status === "PERLU_PERBAIKAN" && "border-amber-300",
                  flashedIds[sub.id] && "realtime-flash"
                )}
              >
                <CardBody className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tabular-nums text-sm font-bold text-gray-900">
                          {sub.number ?? "DRAF"}
                        </span>
                        <SubmissionStatusBadge status={sub.status} />
                        {(linkedOrder || poNumberDisplay || hasPoAttached) && (
                          <PoStatusBadge status={derivedPoStatus} />
                        )}
                        <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-700">
                          {sub.type === "PERPANJANGAN" ? "Perpanjangan" : "Pengajuan Baru"}
                        </span>
                        {isParentCompany && (
                          <span className="rounded bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-[var(--primary)]">
                            {getCompanyName(sub.company_id)}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm font-semibold text-[var(--primary)]">
                        {ct?.name ?? "Sertifikasi Komersil"}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canEdit && (
                        <Button
                          variant={sub.status === "PERLU_PERBAIKAN" ? "primary" : "secondary"}
                          size="sm"
                          onClick={() =>
                            loadSubmissionIntoWizard(sub, Boolean(sub.renewal_of_certificate_id))
                          }
                        >
                          {sub.status === "PERLU_PERBAIKAN"
                            ? "Perbaiki & Unggah Ulang"
                            : "Lanjutkan Draf"}
                        </Button>
                      )}
                      {linkedOrder && !linkedCert && (
                        <Link
                          href="/order"
                          className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-800 hover:bg-gray-50"
                        >
                          <span>
                            {derivedPoStatus === "MENUNGGU_PO" ? "Unggah PO / Order" : "Pantau Order"}
                          </span>
                          <ArrowRight size={13} />
                        </Link>
                      )}
                      {linkedCert && (
                        <Link
                          href={`/sertifikat/${linkedCert.id}`}
                          className="inline-flex items-center gap-1 rounded-[var(--radius-md)] bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[var(--success)] hover:bg-emerald-100"
                        >
                          <span>Sertifikat {linkedCert.certificate_number}</span>
                          <ArrowRight size={13} />
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Mini-pipeline Permintaan -> PO -> Order -> Sertifikat */}
                  <div className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-sm)] border border-gray-100 bg-gray-50/70 px-3 py-2 text-[11px]">
                    {pipelineSteps.map((pStep, idx) => (
                      <React.Fragment key={pStep.label}>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium",
                            pStep.done
                              ? "bg-emerald-100/80 text-[var(--success)]"
                              : pStep.active
                                ? "bg-sky-100 text-[var(--primary)]"
                                : "bg-gray-200/70 text-gray-500"
                          )}
                        >
                          {pStep.done && <Check size={11} />}
                          <span>{pStep.label}</span>
                        </span>
                        {idx < pipelineSteps.length - 1 && (
                          <ArrowRight size={11} className="text-gray-400" />
                        )}
                      </React.Fragment>
                    ))}
                    {linkedOrder?.number && (
                      <span className="ml-auto tabular-nums font-medium text-gray-600">
                        Order: {linkedOrder.number}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2 text-xs text-gray-700 sm:grid-cols-2">
                    <p>
                      <span className="text-gray-500">Objek:</span>{" "}
                      <strong>{sub.object_description ?? "—"}</strong>
                    </p>
                    <p>
                      <span className="text-gray-500">Lokasi:</span> {sub.location ?? "—"}
                    </p>
                    {poNumberDisplay && (
                      <p className="tabular-nums">
                        <span className="text-gray-500">Nomor PO:</span>{" "}
                        <strong>{poNumberDisplay}</strong>
                      </p>
                    )}
                    {originCert && (
                      <p className="tabular-nums">
                        <span className="text-gray-500">Sertifikat Asal:</span>{" "}
                        {originCert.certificate_number}
                      </p>
                    )}
                    <p className="tabular-nums">
                      <span className="text-gray-500">Diperbarui:</span>{" "}
                      {formatDateTimeWib(sub.updated_at)}
                    </p>
                  </div>

                  {sub.review_note && (
                    <div
                      className={cn(
                        "rounded-[var(--radius-sm)] px-3 py-2 text-xs",
                        sub.status === "PERLU_PERBAIKAN"
                          ? "border border-amber-200 bg-[var(--warning-bg)] text-[var(--warning)]"
                          : "bg-gray-50 text-gray-700"
                      )}
                    >
                      <strong>Catatan Staf BKI:</strong> {sub.review_note}
                    </div>
                  )}
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function SubmissionPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SubmissionContent />
    </Suspense>
  );
}

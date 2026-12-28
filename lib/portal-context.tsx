"use client";

import React, {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type {
  CertStatus,
  Certificate,
  CertificateDocument,
  CertificateType,
  Company,
  CompanyChangeRequest,
  Order,
  OrderStatus,
  OrderStatusHistoryEntry,
  PortalNotification,
  PortalReminderLog,
  PortalRole,
  PortalUser,
  PoStatus,
  RealtimeConnectionState,
  ReminderChannel,
  SecurityActivityEntry,
  Submission,
  SubmissionType,
} from "@/types/database";
import {
  buildInitialSeedSnapshot,
  computeExpectedCertStatus,
  type LocalDatabaseSnapshot,
} from "@/lib/seed-data";
import {
  getSupabaseBrowserClient,
  hasSupabaseConfig,
  setRuntimeSupabaseConfig,
} from "@/lib/supabase/client";
import {
  addMonthsYmd,
  formatDateId,
  formatDateTimeWib,
  getTodayWibDateString,
} from "@/lib/utils";
import { buildSamplePdfBlob } from "@/lib/pdf-preview";
import { ToastViewport, type ToastItem } from "@/components/ui/Toast";

const STORAGE_DB_KEY = "certtrack_portal_db_v4";
const STORAGE_USER_KEY = "certtrack_portal_uid_v1";
const STORAGE_LOCKOUT_KEY = "certtrack_portal_lockout_v1";
const STORAGE_NOTIF_READ_KEY = "certtrack_portal_notif_reads_v1";
const BROADCAST_CHANNEL = "certtrack-portal-realtime-v1";

function readNotifReadMap(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_NOTIF_READ_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveNotifReadEntries(entries: Record<string, string>): void {
  if (typeof window === "undefined") return;
  try {
    const merged = { ...readNotifReadMap(), ...entries };
    // Batasi maksimal 500 entri terbaru agar localStorage tetap ringan
    const keys = Object.keys(merged);
    if (keys.length > 500) {
      for (const k of keys.slice(0, keys.length - 500)) {
        delete merged[k];
      }
    }
    localStorage.setItem(STORAGE_NOTIF_READ_KEY, JSON.stringify(merged));
  } catch {
    // ignore
  }
}

function mergeNotifReads(
  remoteNotifs: PortalNotification[],
  prevNotifs?: PortalNotification[]
): PortalNotification[] {
  const localMap = readNotifReadMap();
  const prevMap = new Map((prevNotifs ?? []).map((n) => [n.id, n.read_at]));
  return remoteNotifs.map((n) => {
    const readAt = n.read_at || prevMap.get(n.id) || localMap[n.id] || null;
    return readAt && !n.read_at ? { ...n, read_at: readAt } : n;
  });
}
const LOCKOUT_DURATION_MS = 30 * 1000; // 30 detik cooldown percobaan login gagal
const MAX_FAILED_LOGINS = 5;
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB (PRD 6.7)
const ALLOWED_UPLOAD_MIMES = ["application/pdf", "image/jpeg", "image/png"];

interface LockoutRecord {
  attempts: number;
  lockedUntilMs: number | null;
}

export interface SubmissionDraftInput {
  id?: string;
  company_id?: string;
  certificate_type_id: string;
  type: SubmissionType;
  renewal_of_certificate_id: string | null;
  object_description: string;
  location: string;
  preferred_date: string;
  field_contact_name: string;
  field_contact_phone: string;
  po_number?: string;
  po_date?: string;
  form_data: Record<string, string>;
}

export interface OrderPoInput {
  orderId: string;
  poNumber: string;
  poDate: string;
  poAmount?: string;
  file?: File | null;
  note?: string;
}

export interface LoginResult {
  ok: boolean;
  mfaRequired?: boolean;
  pendingUser?: PortalUser;
  redirectTo?: string;
  error?: string;
}

interface SignedUrlResult {
  url: string;
  expiresAtIso: string;
  fileName: string;
  mime: string;
}

export interface ClientRuntimeConfig {
  dataSourceMode: "auto" | "bridge" | "supabase" | "local";
  effectiveSource: "bridge" | "supabase" | "local";
  hasValidBridge: boolean;
  databaseApiUrl: string;
  hasValidSupabase: boolean;
  supabaseUrl: string;
  supabaseAnonKey: string;
  realtimeEnabled: boolean;
  realtimePollIntervalSec: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  announcementBanner: string;
  idleTimeoutMinutes: number;
  updatedAt: string | null;
  isDevSession?: boolean;
  devUsername?: string | null;
}

const DEV_VIEWER_USER_ID = "dev-portal-viewer";

function withDevViewerFallback(
  snap: LocalDatabaseSnapshot,
  devEmail?: string | null
): LocalDatabaseSnapshot {
  const nowIso = new Date().toISOString();
  const hasCompanies = snap.companies.length > 0;
  const companies = hasCompanies
    ? snap.companies
    : [
        {
          id: "dev-bki-preview",
          parent_company_id: null,
          code: "BKI-DEV",
          name: "BKI Komersil (Mode Developer)",
          npwp: null,
          address: "Pontianak",
          city: "Pontianak",
          province: "Kalimantan Barat",
          industry: "Inspeksi & Sertifikasi",
          pic_name: "Developer BKI",
          pic_title: "Developer",
          pic_email: (devEmail || "dev@bki-portal.id").toLowerCase(),
          pic_whatsapp: null,
          backup_pic_name: null,
          backup_pic_email: null,
          backup_pic_whatsapp: null,
          extra_reminder_emails: [],
          reminder_channels: ["EMAIL", "INAPP"] as ReminderChannel[],
          account_officer_id: null,
          account_officer: null,
          status: "aktif" as const,
          updated_at: nowIso,
          version: 1,
        },
      ];
  const primaryCompany = companies.find((c) => !c.parent_company_id) ?? companies[0];
  const hasDevViewer = snap.users.some((u) => u.id === DEV_VIEWER_USER_ID);
  const users = hasDevViewer
    ? snap.users
    : [
        {
          id: DEV_VIEWER_USER_ID,
          company_id: primaryCompany.id,
          parent_company_id: null,
          access_scope: "induk_dan_anak" as const,
          controlled_by_parent: false,
          full_name: "Developer BKI",
          email: (devEmail || "dev@bki-portal.id").toLowerCase(),
          phone: null,
          role: "company_admin" as const,
          status: "aktif" as const,
          last_login_at: nowIso,
          mfa_enabled: false,
          created_at: nowIso,
          updated_at: nowIso,
          version: 1,
        },
        ...snap.users,
      ];
  return { ...snap, companies, users };
}

export interface CreateSubsidiaryInput {
  name: string;
  code?: string;
  npwp?: string;
  address?: string;
  city?: string;
  province?: string;
  industry?: string;
  pic_name: string;
  pic_title?: string;
  pic_email: string;
  pic_whatsapp?: string;
  admin_password?: string;
}

interface PortalContextValue {
  ready: boolean;
  isSupabaseMode: boolean;
  isBridgeMode: boolean;
  bridgeAccounts: Array<{ email: string; label: string; password: string }>;
  runtimeConfig: ClientRuntimeConfig | null;
  announcementBanner: string;
  maintenanceMode: boolean;
  reloadRuntimeConfig: () => Promise<void>;
  todayWib: string;
  nowMs: number;
  currentUser: PortalUser | null;
  company: Company | null;
  parentCompany: Company | null;
  subsidiaries: Company[];
  accessibleCompanies: Company[];
  isParentCompany: boolean;
  canManageSubsidiaries: boolean;
  selectedCompanyId: string;
  setSelectedCompanyId: (companyId: string) => void;
  getCompanyName: (companyId: string) => string;
  getCompanyCertSummary: (companyId: string) => {
    total: number;
    aktif: number;
    expiring: number;
    expired: number;
  };
  companyUsers: PortalUser[];
  certificateTypes: CertificateType[];
  certificates: Certificate[];
  documents: CertificateDocument[];
  reminders: PortalReminderLog[];
  submissions: Submission[];
  orders: Order[];
  orderHistory: OrderStatusHistoryEntry[];
  notifications: PortalNotification[];
  unreadNotifCount: number;
  changeRequests: CompanyChangeRequest[];
  securityLogs: SecurityActivityEntry[];
  connectionState: RealtimeConnectionState;
  flashedIds: Record<string, boolean>;
  pendingExternalUpdate: boolean;
  applyPendingExternalUpdate: () => void;
  setFormEditing: (editing: boolean) => void;
  notifyToast: (toast: Omit<ToastItem, "id">) => void;

  // Auth
  login: (
    email: string,
    password: string,
    options?: { demo?: boolean }
  ) => Promise<LoginResult>;
  verifyMfaLogin: (pendingUser: PortalUser, code: string) => Promise<LoginResult>;
  logout: (expired?: boolean) => Promise<void>;
  acceptInvitation: (
    token: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; email?: string }>;
  getInvitationPreview: (
    token: string
  ) => { email: string; full_name: string; companyName: string; expired: boolean } | null;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  completePasswordReset: (
    email: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  changePassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  toggleMfa: (enable: boolean, otpCode: string) => Promise<{ ok: boolean; error?: string }>;

  // Helpers bisnis
  getCertificateType: (typeId: string) => CertificateType | undefined;
  canRequestRenewal: (cert: Certificate) => boolean;
  createSignedDocumentUrl: (
    docId: string
  ) => Promise<{ ok: boolean; data?: SignedUrlResult; error?: string }>;

  // My Company
  createSubsidiaryCompany: (
    input: CreateSubsidiaryInput
  ) => Promise<{ ok: boolean; company?: Company; error?: string }>;
  updatePicContactWithOtp: (
    payload: {
      pic_name: string;
      pic_title: string;
      pic_email: string;
      pic_whatsapp: string;
      backup_pic_name: string;
      backup_pic_email: string;
      backup_pic_whatsapp: string;
    },
    otpCode: string
  ) => Promise<{ ok: boolean; error?: string }>;
  proposeCompanyLegalChange: (
    changes: Record<string, string>
  ) => Promise<{ ok: boolean; error?: string }>;
  updateReminderPreferences: (
    channels: ReminderChannel[],
    extraEmails: string[]
  ) => Promise<{ ok: boolean; error?: string }>;
  inviteCompanyUser: (
    fullName: string,
    email: string,
    role: PortalRole
  ) => Promise<{ ok: boolean; token?: string; error?: string }>;
  updateCompanyUserRole: (
    targetUserId: string,
    role: PortalRole
  ) => Promise<{ ok: boolean; error?: string }>;
  toggleCompanyUserStatus: (targetUserId: string) => Promise<{ ok: boolean; error?: string }>;

  // Submission & Dokumen
  saveSubmissionDraft: (
    input: SubmissionDraftInput
  ) => Promise<{ ok: boolean; submission?: Submission; error?: string }>;
  uploadSubmissionDocument: (
    submissionId: string,
    documentKey: string,
    file: File
  ) => Promise<{ ok: boolean; doc?: CertificateDocument; error?: string }>;
  removeSubmissionDocument: (docId: string) => Promise<{ ok: boolean; error?: string }>;
  submitSubmission: (submissionId: string) => Promise<{ ok: boolean; error?: string }>;
  submitOrderPo: (input: OrderPoInput) => Promise<{ ok: boolean; error?: string }>;

  // Notifikasi
  markNotificationRead: (notifId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  refreshData: () => Promise<void>;

  // Simulasi Realtime Staf Internal BKI (Mode Demo / Uji Kriteria Penerimaan)
  simulateStaffUpdateValidity: (certId?: string) => void;
  simulateIncomingReminderH30: (certId?: string) => void;
  simulateAdvanceActiveOrder: (orderId?: string) => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

function makeId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}-${hex}`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error("Gagal membaca berkas."));
    reader.readAsDataURL(file);
  });
}

function BridgePresencePathWatcher({
  enabled,
  user,
  onPathChange,
}: {
  enabled: boolean;
  user: PortalUser | null;
  onPathChange: (user: PortalUser, path: string) => void;
}) {
  const pathname = usePathname();
  useEffect(() => {
    if (!enabled || !user) return;
    onPathChange(user, pathname);
  }, [enabled, onPathChange, pathname, user]);
  return null;
}

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  const [runtimeConfig, setRuntimeConfig] = useState<ClientRuntimeConfig | null>(null);
  const isSupabaseMode = runtimeConfig
    ? runtimeConfig.effectiveSource === "supabase"
    : hasSupabaseConfig();
  const isBridgeMode = runtimeConfig?.effectiveSource === "bridge";

  const [ready, setReady] = useState(false);
  const [nowMs, setNowMs] = useState<number>(1796947200000); // Diperbarui saat mount di browser
  const [todayWib, setTodayWib] = useState<string>("2026-12-11");

  const [db, setDb] = useState<LocalDatabaseSnapshot | null>(null);
  const [activeUserId, setActiveUserId] = useState<string | null>(null);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("ALL");
  const [connectionState, setConnectionState] = useState<RealtimeConnectionState>("live");
  const [flashedIds, setFlashedIds] = useState<Record<string, boolean>>({});
  const [pendingExternalUpdate, setPendingExternalUpdate] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const deferredSnapshotRef = useRef<LocalDatabaseSnapshot | null>(null);
  const pendingSupabaseReloadRef = useRef(false);
  const pendingBridgeReloadRef = useRef(false);
  const pendingSupabasePwdRef = useRef<{ email: string; password: string } | null>(null);
  const devSessionRef = useRef<{ active: boolean; username: string | null }>({
    active: false,
    username: null,
  });
  const activeFormsRef = useRef<number>(0);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const uploadedBlobUrlsRef = useRef<Record<string, string>>({});
  const uploadedFilesBase64Ref = useRef<
    Record<
      string,
      { file_name: string; mime: string; content_base64: string; category: "PO" | "DIUNGGAH_CUSTOMER" }
    >
  >({});

  const notifyToast = useCallback((toast: Omit<ToastItem, "id">) => {
    const id = makeId("toast");
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const triggerFlash = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setFlashedIds((prev) => {
      const next = { ...prev };
      for (const id of ids) next[id] = true;
      return next;
    });
    window.setTimeout(() => {
      setFlashedIds((prev) => {
        const next = { ...prev };
        for (const id of ids) delete next[id];
        return next;
      });
    }, 2200);
  }, []);

  const setFormEditing = useCallback((editing: boolean) => {
    activeFormsRef.current = Math.max(0, activeFormsRef.current + (editing ? 1 : -1));
  }, []);

  const persistSnapshot = useCallback(
    (
      updater: (prev: LocalDatabaseSnapshot) => LocalDatabaseSnapshot,
      broadcastMeta?: { flashed?: string[]; toastTitle?: string; toastDesc?: string }
    ) => {
      setDb((prev) => {
        const base = prev ?? buildInitialSeedSnapshot(todayWib);
        const next = updater(base);
        try {
          localStorage.setItem(STORAGE_DB_KEY, JSON.stringify(next));
        } catch {
          // Abaikan kuota penyimpanan lokal
        }
        if (channelRef.current) {
          channelRef.current.postMessage({
            type: "SNAPSHOT_UPDATED",
            flashed: broadcastMeta?.flashed ?? [],
            toastTitle: broadcastMeta?.toastTitle,
            toastDesc: broadcastMeta?.toastDesc,
          });
        }
        return next;
      });
      if (broadcastMeta?.flashed?.length) {
        triggerFlash(broadcastMeta.flashed);
      }
    },
    [todayWib, triggerFlash]
  );

  const loadLocalSnapshot = useCallback((currentWib: string) => {
    try {
      localStorage.removeItem("certtrack_portal_db_v1");
      localStorage.removeItem("certtrack_portal_db_v2");
      localStorage.removeItem("certtrack_portal_db_v3");
    } catch {
      // ignore
    }

    let loadedDb: LocalDatabaseSnapshot | null = null;
    try {
      const raw = localStorage.getItem(STORAGE_DB_KEY);
      if (raw) {
        loadedDb = JSON.parse(raw) as LocalDatabaseSnapshot;
      }
    } catch {
      loadedDb = null;
    }

    if (!loadedDb) {
      loadedDb = buildInitialSeedSnapshot(currentWib);
      try {
        localStorage.setItem(STORAGE_DB_KEY, JSON.stringify(loadedDb));
      } catch {
        // ignore
      }
    } else {
      const tMap = new Map(loadedDb.certificateTypes.map((t) => [t.id, t]));
      loadedDb = {
        ...loadedDb,
        notifications: mergeNotifReads(loadedDb.notifications ?? []),
        certificates: loadedDb.certificates.map((c) => ({
          ...c,
          status: computeExpectedCertStatus(
            c,
            tMap.get(c.certificate_type_id)?.expiring_threshold_days ?? 90,
            currentWib
          ),
        })),
      };
    }

    const rawStoredUid = localStorage.getItem(STORAGE_USER_KEY);
    const matchedStoredUser =
      rawStoredUid && rawStoredUid !== "NONE"
        ? loadedDb.users.find((u) => u.id === rawStoredUid && u.status === "aktif")
        : undefined;
    const isDevActive = devSessionRef.current.active;
    const finalDb = isDevActive
      ? withDevViewerFallback(loadedDb, devSessionRef.current.username)
      : loadedDb;
    const nextUid = matchedStoredUser
      ? matchedStoredUser.id
      : isDevActive
        ? DEV_VIEWER_USER_ID
        : null;
    if (!matchedStoredUser && rawStoredUid && rawStoredUid !== "NONE") {
      try {
        localStorage.removeItem(STORAGE_USER_KEY);
      } catch {
        // ignore
      }
    }

    setDb(finalDb);
    setActiveUserId(nextUid);
    setConnectionState(navigator.onLine ? "live" : "offline");

    if (nextUid) {
      fetch("/api/demo-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: nextUid }),
      }).catch(() => undefined);
    }
  }, []);

  const loadSupabaseSnapshot = useCallback(async (silent = false): Promise<boolean> => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return false;
    if (!silent) setConnectionState("reconnecting");

    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      // Fallback: cek sesi cookie Supabase Terpadu (portal_users di database-bki)
      try {
        const unifiedRes = await fetch("/api/supabase-portal/snapshot", { cache: "no-store" });
        if (unifiedRes.ok) {
          const unifiedJson = (await unifiedRes.json()) as {
            ok?: boolean;
            activeUserId?: string;
            snapshot?: LocalDatabaseSnapshot;
          };
          if (unifiedJson.ok && unifiedJson.snapshot && unifiedJson.activeUserId) {
            const mergedSnap: LocalDatabaseSnapshot = {
              ...unifiedJson.snapshot,
              notifications: mergeNotifReads(unifiedJson.snapshot.notifications ?? []),
            };
            setDb(mergedSnap);
            setActiveUserId(unifiedJson.activeUserId);
            setConnectionState(navigator.onLine ? "live" : "offline");
            return true;
          }
        }
      } catch {
        // ignore
      }
      setActiveUserId(null);
      setDb(null);
      setConnectionState(navigator.onLine ? "live" : "offline");
      return false;
    }

    const { data: myProfile, error: profErr } = await supabase
      .from("portal_users")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (profErr || !myProfile) {
      setActiveUserId(null);
      setDb(null);
      setConnectionState(navigator.onLine ? "live" : "offline");
      return false;
    }

    const companyId = String(myProfile.company_id);

    // Muat perusahaan sendiri + anak perusahaan (jika induk) atau induk (jika anak)
    const [ownAndChildCompsRes, typesRes, notifRes] = await Promise.all([
      supabase
        .from("companies")
        .select("*")
        .or(`id.eq.${companyId},parent_company_id.eq.${companyId}`)
        .is("deleted_at", null),
      supabase.from("certificate_types").select("*").eq("is_active", true),
      supabase
        .from("notifications")
        .select("*")
        .eq("user_id", String(myProfile.id))
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    const rawCompanies = (ownAndChildCompsRes.data ?? []) as Array<Record<string, unknown>>;
    const accessibleIds = Array.from(
      new Set([companyId, ...rawCompanies.map((c) => String(c.id))])
    );

    const [usersRes, certsRes, docsRes, remRes, subsRes, ordersRes, ccrRes] = await Promise.all([
      supabase.from("portal_users").select("*").in("company_id", accessibleIds),
      supabase
        .from("certificates")
        .select("*")
        .in("company_id", accessibleIds)
        .is("deleted_at", null),
      supabase
        .from("certificate_documents")
        .select("*")
        .in("company_id", accessibleIds)
        .eq("visible_in_portal", true)
        .is("deleted_at", null),
      supabase
        .from("reminders")
        .select("*")
        .in("company_id", accessibleIds)
        .eq("status", "TERKIRIM"),
      supabase.from("submissions").select("*").in("company_id", accessibleIds),
      supabase.from("orders").select("*").in("company_id", accessibleIds),
      supabase.from("company_change_requests").select("*").in("company_id", accessibleIds),
    ]);

    const orderRows = (ordersRes.data ?? []) as Array<Record<string, unknown>>;
    const orderIds = orderRows.map((o) => String(o.id));
    const historyRes =
      orderIds.length > 0
        ? await supabase
          .from("order_status_history")
          .select("*")
          .in("order_id", orderIds)
          .eq("visible_in_portal", true)
        : { data: [] };

    const mappedCompany: Company[] = rawCompanies.map((rawCompany) => ({
      id: String(rawCompany.id),
      parent_company_id: (rawCompany.parent_company_id as string | null) ?? null,
      code: (rawCompany.code as string | null) ?? null,
      name: String(rawCompany.name ?? ""),
      npwp: (rawCompany.npwp as string | null) ?? null,
      address: (rawCompany.address as string | null) ?? null,
      city: (rawCompany.city as string | null) ?? null,
      province: (rawCompany.province as string | null) ?? null,
      industry: (rawCompany.industry as string | null) ?? null,
      pic_name: (rawCompany.pic_name as string | null) ?? null,
      pic_title: (rawCompany.pic_title as string | null) ?? null,
      pic_email: (rawCompany.pic_email as string | null) ?? null,
      pic_whatsapp: (rawCompany.pic_whatsapp as string | null) ?? null,
      backup_pic_name: (rawCompany.backup_pic_name as string | null) ?? null,
      backup_pic_email: (rawCompany.backup_pic_email as string | null) ?? null,
      backup_pic_whatsapp: (rawCompany.backup_pic_whatsapp as string | null) ?? null,
      extra_reminder_emails: Array.isArray(rawCompany.extra_reminder_emails)
        ? (rawCompany.extra_reminder_emails as string[])
        : [],
      reminder_channels: Array.isArray(rawCompany.reminder_channels)
        ? (rawCompany.reminder_channels as ReminderChannel[])
        : ["EMAIL", "INAPP"],
      account_officer_id: (rawCompany.account_officer_id as string | null) ?? null,
      account_officer: null,
      status: (rawCompany.status as "aktif" | "nonaktif") ?? "aktif",
      updated_at: String(rawCompany.updated_at ?? new Date().toISOString()),
      version: Number(rawCompany.version ?? 1),
    }));

    const mappedOrders: Order[] = orderRows.map((o) => ({
      id: String(o.id),
      number: (o.number as string | null) ?? null,
      submission_id: String(o.submission_id),
      company_id: String(o.company_id),
      certificate_type_id: String(o.certificate_type_id),
      status: o.status as OrderStatus,
      assigned_surveyor_name: (o.assigned_surveyor_name as string | null) ?? null,
      account_officer_id: (o.account_officer_id as string | null) ?? null,
      scheduled_at: (o.scheduled_at as string | null) ?? null,
      resulting_certificate_id: (o.resulting_certificate_id as string | null) ?? null,
      completed_at: (o.completed_at as string | null) ?? null,
      po_number: (o.po_number as string | null) ?? null,
      po_date: (o.po_date as string | null) ?? null,
      po_status: (o.po_status as PoStatus | null) ?? undefined,
      po_document_id: (o.po_document_id as string | null) ?? null,
      created_at: String(o.created_at ?? new Date().toISOString()),
      updated_at: String(o.updated_at ?? new Date().toISOString()),
      version: Number(o.version ?? 1),
    }));

    const snapshot: LocalDatabaseSnapshot = {
      companies: mappedCompany,
      users: (usersRes.data ?? []) as PortalUser[],
      certificateTypes: ((typesRes.data ?? []) as CertificateType[]).map((t) => ({
        ...t,
        required_documents: Array.isArray(t.required_documents) ? t.required_documents : [],
        submission_form_schema: t.submission_form_schema ?? {},
      })),
      certificates: (certsRes.data ?? []) as Certificate[],
      documents: (docsRes.data ?? []) as CertificateDocument[],
      reminders: (remRes.data ?? []) as PortalReminderLog[],
      submissions: ((subsRes.data ?? []) as Submission[]).map((s) => ({
        ...s,
        po_number: s.po_number ?? (s.form_data?.nomor_po || null),
        po_date: s.po_date ?? (s.form_data?.tanggal_po || null),
        form_data: s.form_data ?? {},
      })),
      orders: mappedOrders,
      orderHistory: (historyRes.data ?? []) as OrderStatusHistoryEntry[],
      notifications: mergeNotifReads((notifRes.data ?? []) as PortalNotification[]),
      changeRequests: (ccrRes.data ?? []) as CompanyChangeRequest[],
      securityLogs: {},
      passwords: {},
      invitations: [],
    };

    setDb(snapshot);
    setActiveUserId(String(myProfile.id));
    setConnectionState(navigator.onLine ? "live" : "offline");
    return true;
  }, []);

  const loadBridgeSnapshot = useCallback(async (silent = false): Promise<boolean> => {
    if (!silent) setConnectionState("reconnecting");
    try {
      const res = await fetch("/api/sync/snapshot", { cache: "no-store" });
      if (!res.ok) {
        setConnectionState(navigator.onLine ? "reconnecting" : "offline");
        return false;
      }
      const json = (await res.json()) as {
        ok?: boolean;
        snapshot?: LocalDatabaseSnapshot;
      };
      if (!json.ok || !json.snapshot) return false;

      const snap = devSessionRef.current.active
        ? withDevViewerFallback(json.snapshot, devSessionRef.current.username)
        : json.snapshot;
      setDb((prev) => {
        if (!prev) {
          return {
            ...snap,
            notifications: mergeNotifReads(snap.notifications ?? []),
          };
        }
        const remoteSubIds = new Set(snap.submissions.map((s) => s.id));
        const localDrafts = prev.submissions.filter(
          (s) => s.status === "DRAF" && !remoteSubIds.has(s.id)
        );
        const localDraftIds = new Set(localDrafts.map((s) => s.id));
        const remoteDocIds = new Set(snap.documents.map((d) => d.id));
        const localPreservedDocs = prev.documents.filter(
          (d) =>
            !remoteDocIds.has(d.id) &&
            ((d.submission_id && localDraftIds.has(d.submission_id)) ||
              (d.order_id && d.document_key === "dokumen_po"))
        );
        const mergedOrders = snap.orders.map((remoteOrder) => {
          if (remoteOrder.po_number || remoteOrder.po_document_id) return remoteOrder;
          const localOrder = prev.orders.find((lo) => lo.id === remoteOrder.id);
          if (!localOrder?.po_number && !localOrder?.po_document_id) return remoteOrder;
          return {
            ...remoteOrder,
            po_number: localOrder.po_number,
            po_date: localOrder.po_date,
            po_status: localOrder.po_status,
            po_document_id: localOrder.po_document_id,
          };
        });
        return {
          ...snap,
          submissions: [...localDrafts, ...snap.submissions],
          documents: [...localPreservedDocs, ...snap.documents],
          orders: mergedOrders,
          notifications: mergeNotifReads(snap.notifications ?? [], prev.notifications),
        };
      });

      const storedUid = localStorage.getItem(STORAGE_USER_KEY);
      const nextUid =
        storedUid &&
          storedUid !== "NONE" &&
          snap.users.some((u) => u.id === storedUid && u.status === "aktif")
          ? storedUid
          : devSessionRef.current.active
            ? DEV_VIEWER_USER_ID
            : null;
      setActiveUserId(nextUid);
      setConnectionState(navigator.onLine ? "live" : "offline");
      return true;
    } catch {
      setConnectionState(navigator.onLine ? "reconnecting" : "offline");
      return false;
    }
  }, []);

  const reloadRuntimeConfig = useCallback(async () => {
    const currentWib = getTodayWibDateString(Date.now());
    try {
      const res = await fetch("/api/portal-runtime", { cache: "no-store" });
      if (res.ok) {
        const cfg = (await res.json()) as ClientRuntimeConfig;
        devSessionRef.current = {
          active: Boolean(cfg.isDevSession),
          username: cfg.devUsername ?? null,
        };
        setRuntimeConfig(cfg);
        if (cfg.effectiveSource === "supabase" && cfg.supabaseUrl && cfg.supabaseAnonKey) {
          setRuntimeSupabaseConfig({ url: cfg.supabaseUrl, anonKey: cfg.supabaseAnonKey });
          await loadSupabaseSnapshot(false);
        } else if (cfg.effectiveSource === "bridge") {
          setRuntimeSupabaseConfig(null);
          const ok = await loadBridgeSnapshot(false);
          if (!ok) loadLocalSnapshot(currentWib);
        } else {
          setRuntimeSupabaseConfig(null);
          loadLocalSnapshot(currentWib);
        }
        return;
      }
    } catch {
      // Abaikan jika offline dan gunakan fallback lokal/env
    }
    if (hasSupabaseConfig()) {
      await loadSupabaseSnapshot(false);
    } else {
      loadLocalSnapshot(currentWib);
    }
  }, [loadBridgeSnapshot, loadLocalSnapshot, loadSupabaseSnapshot]);

  // Muat state awal & konfigurasi runtime dari server di browser
  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      const currentMs = Date.now();
      const currentWib = getTodayWibDateString(currentMs);
      if (cancelled) return;
      setNowMs(currentMs);
      setTodayWib(currentWib);

      let loadedRuntime: ClientRuntimeConfig | null = null;
      try {
        const res = await fetch("/api/portal-runtime", { cache: "no-store" });
        if (res.ok) {
          loadedRuntime = (await res.json()) as ClientRuntimeConfig;
        }
      } catch {
        loadedRuntime = null;
      }

      if (cancelled) return;
      if (loadedRuntime) {
        devSessionRef.current = {
          active: Boolean(loadedRuntime.isDevSession),
          username: loadedRuntime.devUsername ?? null,
        };
        setRuntimeConfig(loadedRuntime);
        if (
          loadedRuntime.effectiveSource === "supabase" &&
          loadedRuntime.supabaseUrl &&
          loadedRuntime.supabaseAnonKey
        ) {
          setRuntimeSupabaseConfig({
            url: loadedRuntime.supabaseUrl,
            anonKey: loadedRuntime.supabaseAnonKey,
          });
        } else {
          setRuntimeSupabaseConfig(null);
        }
      }

      const source = loadedRuntime
        ? loadedRuntime.effectiveSource
        : hasSupabaseConfig()
          ? "supabase"
          : "local";

      if (source === "supabase") {
        await loadSupabaseSnapshot(true);
      } else if (source === "bridge") {
        const ok = await loadBridgeSnapshot(true);
        if (!ok) loadLocalSnapshot(currentWib);
      } else {
        loadLocalSnapshot(currentWib);
      }

      if (!cancelled) {
        setReady(true);
      }
    }

    void bootstrap();

    const clockTimer = window.setInterval(() => {
      const ms = Date.now();
      setNowMs(ms);
      setTodayWib(getTodayWibDateString(ms));
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(clockTimer);
    };
  }, [loadBridgeSnapshot, loadLocalSnapshot, loadSupabaseSnapshot]);

  // Sinkronisasi Realtime lintas tab (BroadcastChannel) + Online/Offline + Fallback Polling
  useEffect(() => {
    if (!ready) return;

    function handleOnline() {
      setConnectionState("reconnecting");
      if (isSupabaseMode) {
        void loadSupabaseSnapshot(true);
      } else if (isBridgeMode) {
        void loadBridgeSnapshot(true);
      } else {
        window.setTimeout(() => setConnectionState("live"), 700);
      }
    }

    function handleOffline() {
      setConnectionState("offline");
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    if (!isSupabaseMode && !isBridgeMode && typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel(BROADCAST_CHANNEL);
      channelRef.current = bc;
      bc.onmessage = (event) => {
        if (event.data?.type !== "SNAPSHOT_UPDATED") return;
        try {
          const raw = localStorage.getItem(STORAGE_DB_KEY);
          if (!raw) return;
          const incoming = JSON.parse(raw) as LocalDatabaseSnapshot;
          if (activeFormsRef.current > 0) {
            deferredSnapshotRef.current = incoming;
            setPendingExternalUpdate(true);
          } else {
            setDb(incoming);
            if (Array.isArray(event.data.flashed)) {
              triggerFlash(event.data.flashed);
            }
          }
          if (event.data.toastTitle) {
            notifyToast({
              title: event.data.toastTitle,
              description: event.data.toastDesc,
              tone: "info",
            });
          }
        } catch {
          // ignore
        }
      };
    }

    const pollMs = Math.max(5, runtimeConfig?.realtimePollIntervalSec ?? 30) * 1000;
    const pollTimer = window.setInterval(() => {
      if (!navigator.onLine) return;
      if (activeFormsRef.current > 0) return;
      if (isSupabaseMode) {
        void loadSupabaseSnapshot(true);
        return;
      }
      if (isBridgeMode) {
        void loadBridgeSnapshot(true);
        return;
      }
      try {
        const raw = localStorage.getItem(STORAGE_DB_KEY);
        if (raw) {
          setDb(JSON.parse(raw) as LocalDatabaseSnapshot);
        }
      } catch {
        // ignore
      }
    }, pollMs);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.clearInterval(pollTimer);
      channelRef.current?.close();
      channelRef.current = null;
    };
  }, [
    isBridgeMode,
    isSupabaseMode,
    loadBridgeSnapshot,
    loadSupabaseSnapshot,
    notifyToast,
    ready,
    runtimeConfig?.realtimePollIntervalSec,
    triggerFlash,
  ]);

  const activeSseUser = db?.users.find((u) => u.id === activeUserId && u.status === "aktif");
  const sseUserId = activeSseUser?.id ?? "";
  const sseUserEmail = activeSseUser?.email ?? "";
  const sseCompanyId = activeSseUser?.company_id ?? "";

  // Langganan SSE Realtime Web Database Bridge (database-bki.vercel.app)
  useEffect(() => {
    if (!isBridgeMode || !ready) return;
    if (runtimeConfig && !runtimeConfig.realtimeEnabled) return;

    const sseUrl = new URL("/api/sync/events", window.location.origin);
    if (sseUserId) sseUrl.searchParams.set("portal_user_id", sseUserId);
    if (sseUserEmail) sseUrl.searchParams.set("email", sseUserEmail);
    if (sseCompanyId) sseUrl.searchParams.set("company_id", sseCompanyId);

    const es = new EventSource(sseUrl.pathname + sseUrl.search);

    es.onopen = () => {
      setConnectionState("live");
    };

    es.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as {
          id?: string;
          entity?: string;
          action?: string;
          entity_id?: string | null;
          entityId?: string | null;
          summary?: string | null;
        };

        if (payload.action === "ERROR") {
          setConnectionState("reconnecting");
          return;
        }
        setConnectionState("live");

        const targetId = payload.entity_id || payload.entityId;
        if (targetId) triggerFlash([targetId]);

        const isDataEvent =
          (payload.entity && payload.entity !== "system") || payload.action === "SYNC";
        if (!isDataEvent) return;

        if (activeFormsRef.current > 0) {
          pendingBridgeReloadRef.current = true;
          setPendingExternalUpdate(true);
        } else {
          void loadBridgeSnapshot(true);
        }

        if (payload.summary && runtimeConfig?.isDevSession) {
          notifyToast({
            title: "Sinkronisasi Realtime Database BKI",
            description: payload.summary,
            tone: "info",
          });
        }
      } catch {
        // ignore malformed SSE event
      }
    };

    es.onerror = () => {
      setConnectionState(navigator.onLine ? "reconnecting" : "offline");
    };

    return () => {
      es.close();
    };
  }, [
    isBridgeMode,
    loadBridgeSnapshot,
    notifyToast,
    ready,
    runtimeConfig,
    sseCompanyId,
    sseUserEmail,
    sseUserId,
    triggerFlash,
  ]);

  // Langganan Supabase Realtime bila konfigurasi Supabase aktif (PRD 7)
  useEffect(() => {
    if (!isSupabaseMode || !ready) return;
    if (runtimeConfig && !runtimeConfig.realtimeEnabled) return;
    const supabase = getSupabaseBrowserClient();
    const user = db?.users.find((u) => u.id === activeUserId);
    if (!supabase || !user) return;

    const handleRealtimeDbChange = (changedId?: string) => {
      if (changedId) triggerFlash([changedId]);
      if (activeFormsRef.current > 0) {
        pendingSupabaseReloadRef.current = true;
        setPendingExternalUpdate(true);
      } else {
        void loadSupabaseSnapshot(true);
      }
    };

    const companyFilter = `company_id=eq.${user.company_id}`;
    const channel = supabase
      .channel(`portal-company:${user.company_id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "certificates", filter: companyFilter },
        (payload) => handleRealtimeDbChange((payload.new as { id?: string })?.id)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "certificate_documents", filter: companyFilter },
        (payload) => handleRealtimeDbChange((payload.new as { id?: string })?.id)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "submissions", filter: companyFilter },
        (payload) => handleRealtimeDbChange((payload.new as { id?: string })?.id)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders", filter: companyFilter },
        (payload) => handleRealtimeDbChange((payload.new as { id?: string })?.id)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "reminders", filter: companyFilter },
        (payload) => handleRealtimeDbChange((payload.new as { id?: string })?.id)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "company_change_requests", filter: companyFilter },
        (payload) => handleRealtimeDbChange((payload.new as { id?: string })?.id)
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "companies", filter: `id=eq.${user.company_id}` },
        () => handleRealtimeDbChange()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "portal_users", filter: companyFilter },
        () => handleRealtimeDbChange()
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const row = payload.new as PortalNotification;
          notifyToast({
            title: row.title,
            description: row.body ?? undefined,
            tone: "info",
          });
          handleRealtimeDbChange(row.id);
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") setConnectionState("live");
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnectionState("reconnecting");
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [
    activeUserId,
    db?.users,
    isSupabaseMode,
    loadSupabaseSnapshot,
    notifyToast,
    ready,
    runtimeConfig,
    triggerFlash,
  ]);

  const applyPendingExternalUpdate = useCallback(() => {
    if (deferredSnapshotRef.current) {
      setDb(deferredSnapshotRef.current);
      deferredSnapshotRef.current = null;
    }
    if (pendingSupabaseReloadRef.current) {
      pendingSupabaseReloadRef.current = false;
      void loadSupabaseSnapshot(true);
    }
    if (pendingBridgeReloadRef.current) {
      pendingBridgeReloadRef.current = false;
      void loadBridgeSnapshot(true);
    }
    setPendingExternalUpdate(false);
  }, [loadBridgeSnapshot, loadSupabaseSnapshot]);

  const currentUser = useMemo(() => {
    if (!db || !activeUserId) return null;
    return db.users.find((u) => u.id === activeUserId && u.status === "aktif") ?? null;
  }, [db, activeUserId]);

  const sendPresenceUpdate = useCallback(
    async (
      action: "login" | "heartbeat" | "logout",
      userObj: PortalUser | null,
      pathOverride?: string,
      detail?: string
    ) => {
      if (!isBridgeMode || !userObj) return;
      const resolvedPath =
        pathOverride ??
        (typeof window !== "undefined" ? window.location.pathname : "/dashboard");
      await fetch("/api/sync/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: action === "logout",
        body: JSON.stringify({
          action,
          portal_user_id: userObj.id,
          email: userObj.email,
          company_id: userObj.company_id,
          full_name: userObj.full_name,
          role: userObj.role,
          current_path: resolvedPath,
          detail,
        }),
      }).catch(() => undefined);
    },
    [isBridgeMode]
  );

  const handlePresencePathChange = useCallback(
    (userObj: PortalUser, nextPath: string) => {
      void sendPresenceUpdate("heartbeat", userObj, nextPath);
    },
    [sendPresenceUpdate]
  );

  // Kirim heartbeat presence berkala ke monitor akun online di database-bki
  useEffect(() => {
    if (!isBridgeMode || !ready || !currentUser) return;
    const timer = window.setInterval(() => {
      void sendPresenceUpdate("heartbeat", currentUser);
    }, 25_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [currentUser, isBridgeMode, ready, sendPresenceUpdate]);

  const logout = useCallback(
    async (expired = false) => {
      if (isBridgeMode && currentUser) {
        await sendPresenceUpdate(
          "logout",
          currentUser,
          undefined,
          expired ? "Sesi Portal berakhir otomatis (idle timeout)" : "Logout dari Portal Perusahaan"
        );
      }
      if (isSupabaseMode) {
        const supabase = getSupabaseBrowserClient();
        await supabase?.auth.signOut();
        await fetch("/api/supabase-portal/auth", { method: "DELETE" }).catch(() => undefined);
      }
      if (runtimeConfig?.isDevSession || devSessionRef.current.active) {
        await fetch("/api/dev/auth", { method: "DELETE" }).catch(() => undefined);
        devSessionRef.current = { active: false, username: null };
        setRuntimeConfig((prev) =>
          prev ? { ...prev, isDevSession: false, devUsername: null } : prev
        );
      }
      await fetch("/api/demo-session", { method: "DELETE" }).catch(() => undefined);
      try {
        localStorage.setItem(STORAGE_USER_KEY, "NONE");
      } catch {
        // ignore
      }
      setActiveUserId(null);
      setSelectedCompanyId("ALL");
      router.push(expired ? "/login?expired=1" : "/login");
    },
    [currentUser, isBridgeMode, isSupabaseMode, router, runtimeConfig?.isDevSession, sendPresenceUpdate]
  );

  // Penguncian otomatis sesi setelah idle timeout (bawaan 30 menit, dapat diatur dev)
  useEffect(() => {
    if (!ready || !currentUser) return;
    const timeoutMs = (runtimeConfig?.idleTimeoutMinutes ?? 30) * 60 * 1000;
    let idleTimer = window.setTimeout(() => {
      void logout(true);
    }, timeoutMs);

    let lastReset = Date.now();
    function resetIdle() {
      const now = Date.now();
      if (now - lastReset < 5000) return;
      lastReset = now;
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        void logout(true);
      }, timeoutMs);
    }

    const events = ["mousemove", "keydown", "click", "touchstart", "scroll"];
    events.forEach((ev) => window.addEventListener(ev, resetIdle, { passive: true }));

    return () => {
      window.clearTimeout(idleTimer);
      events.forEach((ev) => window.removeEventListener(ev, resetIdle));
    };
  }, [ready, currentUser, logout, runtimeConfig?.idleTimeoutMinutes]);

  // ===== Isolasi tenant + hierarki Perusahaan Induk & Anak Perusahaan =====
  // Anak perusahaan (parent_company_id != null) hanya melihat datanya sendiri.
  // Perusahaan induk dapat melihat datanya sendiri + seluruh sub/anak perusahaannya.
  const myCompanyId = currentUser?.company_id ?? null;

  const company = useMemo(() => {
    if (!db || !myCompanyId) return null;
    return db.companies.find((c) => c.id === myCompanyId) ?? null;
  }, [db, myCompanyId]);

  const parentCompany = useMemo(() => {
    if (!db || !company?.parent_company_id) return null;
    return db.companies.find((c) => c.id === company.parent_company_id) ?? null;
  }, [db, company]);

  const subsidiaries = useMemo(() => {
    if (!db || !myCompanyId) return [];
    if (currentUser?.access_scope === "perusahaan_saja") return [];
    return db.companies.filter((c) => c.parent_company_id === myCompanyId);
  }, [currentUser?.access_scope, db, myCompanyId]);

  const isParentCompany = subsidiaries.length > 0;
  const canManageSubsidiaries = Boolean(
    company && !company.parent_company_id && currentUser?.role === "company_admin"
  );

  const accessibleCompanies = useMemo(() => {
    if (!db) return [];
    if (currentUser?.id === DEV_VIEWER_USER_ID) {
      return db.companies;
    }
    if (!company) return [];
    return [company, ...subsidiaries];
  }, [company, currentUser?.id, db, subsidiaries]);

  const accessibleIdSet = useMemo(
    () => new Set(accessibleCompanies.map((c) => c.id)),
    [accessibleCompanies]
  );

  const effectiveViewIds = useMemo(() => {
    if (selectedCompanyId !== "ALL" && accessibleIdSet.has(selectedCompanyId)) {
      return new Set([selectedCompanyId]);
    }
    return accessibleIdSet;
  }, [accessibleIdSet, selectedCompanyId]);

  const getCompanyName = useCallback(
    (companyId: string) => db?.companies.find((c) => c.id === companyId)?.name ?? "—",
    [db?.companies]
  );

  const getCompanyCertSummary = useCallback(
    (companyId: string) => {
      const list = (db?.certificates ?? []).filter((c) => c.company_id === companyId);
      let aktif = 0;
      let expiring = 0;
      let expired = 0;
      for (const c of list) {
        if (c.status === "AKTIF") aktif++;
        else if (c.status === "AKAN_JATUH_TEMPO") expiring++;
        else if (c.status === "KEDALUWARSA") expired++;
      }
      return { total: list.length, aktif, expiring, expired };
    },
    [db?.certificates]
  );

  const companyUsers = useMemo(() => {
    if (!db || !myCompanyId) return [];
    return db.users.filter((u) => u.company_id === myCompanyId);
  }, [db, myCompanyId]);

  const certificateTypes = useMemo(() => {
    if (!db) return [];
    return db.certificateTypes.filter((t) => t.is_active);
  }, [db]);

  const certificates = useMemo(() => {
    if (!db || effectiveViewIds.size === 0) return [];
    return db.certificates.filter((c) => effectiveViewIds.has(c.company_id));
  }, [db, effectiveViewIds]);

  // Hanya dokumen dengan visible_in_portal = true dan berada dalam cakupan perusahaan yang diizinkan
  const documents = useMemo(() => {
    if (!db || effectiveViewIds.size === 0) return [];
    return db.documents
      .filter((d) => effectiveViewIds.has(d.company_id) && d.visible_in_portal)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [db, effectiveViewIds]);

  const reminders = useMemo(() => {
    if (!db || effectiveViewIds.size === 0) return [];
    return db.reminders
      .filter((r) => effectiveViewIds.has(r.company_id) && r.status === "TERKIRIM")
      .sort((a, b) => (b.sent_at ?? b.scheduled_at).localeCompare(a.sent_at ?? a.scheduled_at));
  }, [db, effectiveViewIds]);

  const submissions = useMemo(() => {
    if (!db || effectiveViewIds.size === 0) return [];
    return db.submissions
      .filter((s) => effectiveViewIds.has(s.company_id))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }, [db, effectiveViewIds]);

  const orders = useMemo(() => {
    if (!db || effectiveViewIds.size === 0) return [];
    return db.orders
      .filter((o) => effectiveViewIds.has(o.company_id))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }, [db, effectiveViewIds]);

  const orderHistory = useMemo(() => {
    if (!db || effectiveViewIds.size === 0) return [];
    const allowedOrderIds = new Set(orders.map((o) => o.id));
    return db.orderHistory
      .filter((h) => h.visible_in_portal && allowedOrderIds.has(h.order_id))
      .sort((a, b) => a.changed_at.localeCompare(b.changed_at));
  }, [db, effectiveViewIds, orders]);

  const notifications = useMemo(() => {
    if (!db || !currentUser) return [];
    return db.notifications
      .filter((n) => n.user_id === currentUser.id && n.company_id === currentUser.company_id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [db, currentUser]);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.read_at).length,
    [notifications]
  );

  const changeRequests = useMemo(() => {
    if (!db || !myCompanyId) return [];
    return db.changeRequests
      .filter((cr) => cr.company_id === myCompanyId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [db, myCompanyId]);

  const securityLogs = useMemo(() => {
    if (!db || !currentUser) return [];
    return db.securityLogs[currentUser.id] ?? [];
  }, [db, currentUser]);

  const appendSecurityLog = useCallback(
    (userId: string, action: string, detail: string) => {
      const entry: SecurityActivityEntry = {
        id: makeId("sec"),
        action,
        detail,
        at: new Date().toISOString(),
      };
      persistSnapshot((prev) => ({
        ...prev,
        securityLogs: {
          ...prev.securityLogs,
          [userId]: [entry, ...(prev.securityLogs[userId] ?? [])].slice(0, 25),
        },
      }));
    },
    [persistSnapshot]
  );

  // ===== Autentikasi dengan Penguncian 15 Menit & MFA Bridge (PRD 6.1) =====
  const finalizeLocalOrBridgeSession = useCallback(
    async (matchedUser: PortalUser, syncedCompany?: Company | null) => {
      try {
        localStorage.setItem(STORAGE_USER_KEY, matchedUser.id);
      } catch {
        // ignore
      }

      await fetch("/api/demo-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: matchedUser.id }),
      }).catch(() => undefined);

      const loginIso = new Date().toISOString();
      setActiveUserId(matchedUser.id);
      setSelectedCompanyId("ALL");
      persistSnapshot((prev) => {
        const nextCompanies =
          syncedCompany && !prev.companies.some((c) => c.id === syncedCompany.id)
            ? [...prev.companies, syncedCompany]
            : prev.companies;
        const hasUser = prev.users.some((u) => u.id === matchedUser.id);
        const nextUsers = hasUser
          ? prev.users.map((u) =>
            u.id === matchedUser.id
              ? { ...matchedUser, last_login_at: loginIso }
              : u
          )
          : [{ ...matchedUser, last_login_at: loginIso }, ...prev.users];

        return {
          ...prev,
          companies: nextCompanies,
          users: nextUsers,
          securityLogs: {
            ...prev.securityLogs,
            [matchedUser.id]: [
              {
                id: makeId("sec"),
                action: "Login berhasil",
                detail: `Masuk sebagai ${matchedUser.email}`,
                at: loginIso,
              },
              ...(prev.securityLogs[matchedUser.id] ?? []),
            ].slice(0, 25),
          },
        };
      });
    },
    [persistSnapshot]
  );

  const login = useCallback(
    async (
      emailInput: string,
      passwordInput: string,
      options?: { demo?: boolean }
    ): Promise<LoginResult> => {
      const email = emailInput.trim().toLowerCase();
      const isDemoSwitch = Boolean(options?.demo);
      if (!email || (!passwordInput && !isDemoSwitch)) {
        return { ok: false, error: "Masukkan email dan kata sandi." };
      }

      let lockMap: Record<string, LockoutRecord> = {};
      try {
        const rawLock = localStorage.getItem(STORAGE_LOCKOUT_KEY);
        if (rawLock) lockMap = JSON.parse(rawLock) as Record<string, LockoutRecord>;
      } catch {
        lockMap = {};
      }

      const currentLock = lockMap[email] ?? { attempts: 0, lockedUntilMs: null };
      const now = Date.now();
      if (currentLock.lockedUntilMs && currentLock.lockedUntilMs > now) {
        // Jika tersisa lock lama (> 30 detik dari versi 15 menit sebelumnya), bersihkan otomatis agar user tidak terblokir
        if (currentLock.lockedUntilMs - now > LOCKOUT_DURATION_MS) {
          delete lockMap[email];
          try {
            localStorage.setItem(STORAGE_LOCKOUT_KEY, JSON.stringify(lockMap));
          } catch {
            // ignore
          }
        } else {
          const secsLeft = Math.max(1, Math.ceil((currentLock.lockedUntilMs - now) / 1000));
          return {
            ok: false,
            error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${secsLeft} detik.`,
          };
        }
      }

      const recordFailure = (customError?: string) => {
        const attempts =
          currentLock.lockedUntilMs && currentLock.lockedUntilMs <= now
            ? 1
            : currentLock.attempts + 1;
        const lockedUntilMs = attempts >= MAX_FAILED_LOGINS ? now + LOCKOUT_DURATION_MS : null;
        lockMap[email] = { attempts, lockedUntilMs };
        try {
          localStorage.setItem(STORAGE_LOCKOUT_KEY, JSON.stringify(lockMap));
        } catch {
          // ignore
        }
        if (lockedUntilMs) {
          return `Terlalu banyak percobaan gagal. Tunggu ${Math.round(LOCKOUT_DURATION_MS / 1000)} detik sebelum mencoba lagi.`;
        }
        return (
          customError ??
          `Email atau kata sandi tidak sesuai. (${MAX_FAILED_LOGINS - attempts} percobaan tersisa)`
        );
      };

      if (isSupabaseMode) {
        const supabase = getSupabaseBrowserClient();
        if (!supabase) return { ok: false, error: "Layanan autentikasi belum siap." };

        // 1. Coba Supabase Auth standar jika akun dibuat melalui auth.users
        const { error: authErr } = await supabase.auth.signInWithPassword({
          email,
          password: passwordInput,
        });

        if (!authErr) {
          delete lockMap[email];
          localStorage.setItem(STORAGE_LOCKOUT_KEY, JSON.stringify(lockMap));
          const loaded = await loadSupabaseSnapshot(false);
          if (loaded) {
            setSelectedCompanyId("ALL");
            return { ok: true };
          }
        }

        // 2. Fallback: autentikasi langsung ke tabel portal_users pada Supabase Terpadu (database-bki)
        const unifiedRes = await fetch("/api/supabase-portal/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password: passwordInput }),
        }).catch(() => null);

        if (unifiedRes) {
          const unifiedJson = (await unifiedRes.json().catch(() => null)) as {
            ok?: boolean;
            isDeveloper?: boolean;
            devEmail?: string;
            redirectTo?: string;
            mfaRequired?: boolean;
            user?: PortalUser;
            error?: string;
          } | null;

          if (unifiedRes.ok && unifiedJson?.ok && unifiedJson.isDeveloper) {
            delete lockMap[email];
            try {
              localStorage.setItem(STORAGE_LOCKOUT_KEY, JSON.stringify(lockMap));
            } catch {
              // ignore
            }
            devSessionRef.current = {
              active: true,
              username: unifiedJson.devEmail || email,
            };
            await reloadRuntimeConfig();
            setSelectedCompanyId("ALL");
            return { ok: true, redirectTo: unifiedJson.redirectTo || "/dashboard" };
          }

          if (unifiedRes.ok && unifiedJson?.ok && unifiedJson.user) {
            delete lockMap[email];
            try {
              localStorage.setItem(STORAGE_LOCKOUT_KEY, JSON.stringify(lockMap));
            } catch {
              // ignore
            }
            if (unifiedJson.mfaRequired) {
              pendingSupabasePwdRef.current = { email, password: passwordInput };
              return {
                ok: false,
                mfaRequired: true,
                pendingUser: unifiedJson.user,
              };
            }
            pendingSupabasePwdRef.current = null;
            const loaded = await loadSupabaseSnapshot(false);
            if (!loaded) {
              return {
                ok: false,
                error: "Gagal memuat data perusahaan dari Supabase terpadu.",
              };
            }
            setSelectedCompanyId("ALL");
            return { ok: true };
          }
          // Hanya percobaan kredensial tidak valid (401) yang dihitung ke lockout
          if (unifiedRes.status === 401) {
            return { ok: false, error: recordFailure(unifiedJson?.error) };
          }
          return {
            ok: false,
            error:
              unifiedJson?.error ??
              "Gagal memverifikasi akun pada server Supabase Portal.",
          };
        }

        return {
          ok: false,
          error: "Gagal menghubungi endpoint autentikasi Supabase Portal.",
        };
      }

      if (isBridgeMode) {
        const authRes = await fetch("/api/sync/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            password: passwordInput,
            demo: isDemoSwitch,
          }),
        }).catch(() => null);

        if (!authRes) {
          return {
            ok: false,
            error: "Tidak dapat menghubungi server Web Database Bridge.",
          };
        }

        const authJson = (await authRes.json().catch(() => null)) as {
          ok?: boolean;
          isDeveloper?: boolean;
          devEmail?: string;
          redirectTo?: string;
          mfaRequired?: boolean;
          user?: PortalUser;
          company?: Company;
          error?: string;
        } | null;

        if (authRes.ok && authJson?.ok && authJson.isDeveloper) {
          delete lockMap[email];
          try {
            localStorage.setItem(STORAGE_LOCKOUT_KEY, JSON.stringify(lockMap));
          } catch {
            // ignore
          }
          devSessionRef.current = {
            active: true,
            username: authJson.devEmail || authJson.user?.email || email,
          };
          await reloadRuntimeConfig();
          setSelectedCompanyId("ALL");
          return { ok: true, redirectTo: authJson.redirectTo || "/dashboard" };
        }

        if (authRes.ok && authJson?.ok && authJson.user) {
          delete lockMap[email];
          try {
            localStorage.setItem(STORAGE_LOCKOUT_KEY, JSON.stringify(lockMap));
          } catch {
            // ignore
          }
          if (authJson.mfaRequired) {
            return {
              ok: false,
              mfaRequired: true,
              pendingUser: authJson.user,
            };
          }
          await finalizeLocalOrBridgeSession(authJson.user, authJson.company ?? null);
          void loadBridgeSnapshot(true);
          return { ok: true };
        }

        const errMsg = authJson?.error ?? "";
        const isBridgeOrConfigError =
          authRes.status === 400 ||
          authRes.status === 403 ||
          authRes.status >= 500 ||
          errMsg.toLowerCase().includes("unauthorized portal auth request") ||
          errMsg.toLowerCase().includes("unauthorized snapshot request");

        if (isBridgeOrConfigError) {
          return {
            ok: false,
            error: errMsg || "Gagal memverifikasi autentikasi melalui Bridge server.",
          };
        }

        return {
          ok: false,
          error: recordFailure(errMsg || undefined),
        };
      }

      if (!isDemoSwitch && passwordInput) {
        const localDevRes = await fetch("/api/supabase-portal/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password: passwordInput }),
        }).catch(() => null);
        if (localDevRes) {
          const localDevJson = (await localDevRes.json().catch(() => null)) as {
            ok?: boolean;
            isDeveloper?: boolean;
            devEmail?: string;
            redirectTo?: string;
            error?: string;
          } | null;
          if (localDevRes.ok && localDevJson?.ok && localDevJson.isDeveloper) {
            delete lockMap[email];
            try {
              localStorage.setItem(STORAGE_LOCKOUT_KEY, JSON.stringify(lockMap));
            } catch {
              // ignore
            }
            devSessionRef.current = {
              active: true,
              username: localDevJson.devEmail || email,
            };
            await reloadRuntimeConfig();
            setSelectedCompanyId("ALL");
            return { ok: true, redirectTo: localDevJson.redirectTo || "/dashboard" };
          }
          if (localDevRes.status === 401 && localDevJson?.isDeveloper !== undefined) {
            return { ok: false, error: recordFailure(localDevJson?.error) };
          }
        }
      }

      const snapshot = db ?? buildInitialSeedSnapshot(todayWib);
      if (snapshot.users.length === 0 && Object.keys(snapshot.passwords).length === 0) {
        return {
          ok: false,
          error:
            "Belum ada data pengguna pada portal. Hubungkan Supabase / Bridge Database dan buat akun melalui Konsol Dev.",
        };
      }
      const matchedUser = snapshot.users.find((u) => u.email.toLowerCase() === email);
      const expectedPwd = snapshot.passwords[email];

      if (!matchedUser || (!isDemoSwitch && (!expectedPwd || expectedPwd !== passwordInput))) {
        return { ok: false, error: recordFailure() };
      }

      if (matchedUser.status === "nonaktif") {
        return {
          ok: false,
          error: "Akun Anda telah dinonaktifkan. Hubungi Admin Perusahaan atau Account Officer BKI.",
        };
      }
      if (matchedUser.status === "diundang") {
        return {
          ok: false,
          error: "Akun belum diaktifkan. Buka tautan undangan email terlebih dahulu.",
        };
      }

      delete lockMap[email];
      try {
        localStorage.setItem(STORAGE_LOCKOUT_KEY, JSON.stringify(lockMap));
      } catch {
        // ignore
      }
      await finalizeLocalOrBridgeSession(matchedUser);
      return { ok: true };
    },
    [
      db,
      finalizeLocalOrBridgeSession,
      isBridgeMode,
      isSupabaseMode,
      loadBridgeSnapshot,
      loadSupabaseSnapshot,
      reloadRuntimeConfig,
      todayWib,
    ]
  );

  const verifyMfaLogin = useCallback(
    async (pendingUser: PortalUser, codeInput: string): Promise<LoginResult> => {
      const code = codeInput.trim();
      if (!code) {
        return { ok: false, mfaRequired: true, pendingUser, error: "Masukkan kode verifikasi MFA." };
      }

      if (isSupabaseMode && pendingSupabasePwdRef.current) {
        const { email, password } = pendingSupabasePwdRef.current;
        const unifiedRes = await fetch("/api/supabase-portal/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, code }),
        }).catch(() => null);
        const unifiedJson = (await unifiedRes?.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
        } | null;
        if (!unifiedRes || !unifiedRes.ok || !unifiedJson?.ok) {
          return {
            ok: false,
            mfaRequired: true,
            pendingUser,
            error: unifiedJson?.error ?? "Kode verifikasi MFA tidak valid.",
          };
        }
        pendingSupabasePwdRef.current = null;
        await loadSupabaseSnapshot(false);
        setSelectedCompanyId("ALL");
        return { ok: true };
      }

      const res = await fetch("/api/sync/verify-mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: pendingUser.email,
          portal_user_id: pendingUser.id,
          code,
          current_path: "/dashboard",
        }),
      }).catch(() => null);

      const json = (await res?.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res || !res.ok || !json?.ok) {
        return {
          ok: false,
          mfaRequired: true,
          pendingUser,
          error: json?.error ?? "Kode verifikasi MFA tidak valid.",
        };
      }

      await finalizeLocalOrBridgeSession(pendingUser);
      void loadBridgeSnapshot(true);
      return { ok: true };
    },
    [finalizeLocalOrBridgeSession, isSupabaseMode, loadBridgeSnapshot, loadSupabaseSnapshot]
  );

  const getInvitationPreview = useCallback(
    (token: string) => {
      if (!db || !token) return null;
      const inv = db.invitations.find((i) => i.token === token && !i.accepted_at);
      if (!inv) return null;
      const comp = db.companies.find((c) => c.id === inv.company_id);
      const expired = new Date(inv.expires_at).getTime() < Date.now();
      return {
        email: inv.email,
        full_name: inv.full_name,
        companyName: comp?.name ?? "Perusahaan Customer BKI Komersil",
        expired,
      };
    },
    [db]
  );

  const acceptInvitation = useCallback(
    async (token: string, password: string) => {
      if (password.length < 8) {
        return { ok: false, error: "Kata sandi minimal 8 karakter." };
      }
      if (isSupabaseMode) {
        const supabase = getSupabaseBrowserClient();
        const { error } = (await supabase?.auth.updateUser({ password })) ?? {};
        if (error) {
          return {
            ok: false,
            error: "Tautan undangan tidak valid atau telah melewati masa berlaku 7 hari.",
          };
        }
        return { ok: true };
      }

      const snapshot = db ?? buildInitialSeedSnapshot(todayWib);
      const inv = snapshot.invitations.find((i) => i.token === token && !i.accepted_at);
      if (!inv) {
        return { ok: false, error: "Tautan undangan tidak ditemukan atau sudah pernah digunakan." };
      }
      if (new Date(inv.expires_at).getTime() < Date.now()) {
        return {
          ok: false,
          error: "Tautan undangan telah kedaluwarsa (melewati batas 7 hari). Hubungi Admin atau BKI Komersil.",
        };
      }

      const nowIso = new Date().toISOString();
      const existingUser = snapshot.users.find(
        (u) => u.email.toLowerCase() === inv.email.toLowerCase()
      );
      const userId = existingUser?.id ?? makeId("pu");

      persistSnapshot((prev) => {
        const nextUsers = existingUser
          ? prev.users.map((u) =>
            u.id === existingUser.id
              ? { ...u, status: "aktif" as const, last_login_at: nowIso, updated_at: nowIso }
              : u
          )
          : [
            ...prev.users,
            {
              id: userId,
              company_id: inv.company_id,
              full_name: inv.full_name,
              email: inv.email,
              phone: null,
              role: inv.role,
              status: "aktif" as const,
              last_login_at: nowIso,
              mfa_enabled: false,
              created_at: nowIso,
              updated_at: nowIso,
              version: 1,
            },
          ];

        return {
          ...prev,
          users: nextUsers,
          passwords: {
            ...prev.passwords,
            [inv.email.toLowerCase()]: password,
          },
          invitations: prev.invitations.map((i) =>
            i.token === token ? { ...i, accepted_at: nowIso } : i
          ),
        };
      });

      localStorage.setItem(STORAGE_USER_KEY, userId);
      setActiveUserId(userId);
      await fetch("/api/demo-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      }).catch(() => undefined);

      return { ok: true, email: inv.email };
    },
    [db, isSupabaseMode, persistSnapshot, todayWib]
  );

  const requestPasswordReset = useCallback(
    async (emailInput: string) => {
      const email = emailInput.trim().toLowerCase();
      if (!email || !email.includes("@")) {
        return { ok: false, error: "Masukkan alamat email yang valid." };
      }
      if (isSupabaseMode) {
        const supabase = getSupabaseBrowserClient();
        const { error } =
          (await supabase?.auth.resetPasswordForEmail(email, {
            redirectTo: `${window.location.origin}/atur-ulang-kata-sandi`,
          })) ?? {};
        if (error) {
          return { ok: false, error: "Terjadi kendala. Coba lagi atau hubungi cs@bki.co.id." };
        }
      }
      return { ok: true };
    },
    [isSupabaseMode]
  );

  const completePasswordReset = useCallback(
    async (emailInput: string, newPassword: string) => {
      if (newPassword.length < 8) {
        return { ok: false, error: "Kata sandi baru minimal 8 karakter." };
      }
      if (isSupabaseMode) {
        const supabase = getSupabaseBrowserClient();
        const { error } = (await supabase?.auth.updateUser({ password: newPassword })) ?? {};
        if (error) return { ok: false, error: error.message };
        return { ok: true };
      }
      const email = emailInput.trim().toLowerCase();
      persistSnapshot((prev) => ({
        ...prev,
        passwords: {
          ...prev.passwords,
          [email]: newPassword,
        },
      }));
      return { ok: true };
    },
    [isSupabaseMode, persistSnapshot]
  );

  const changePassword = useCallback(
    async (newPassword: string) => {
      if (!currentUser) return { ok: false, error: "Sesi tidak ditemukan." };
      if (newPassword.length < 8) {
        return { ok: false, error: "Kata sandi baru minimal 8 karakter." };
      }
      if (isSupabaseMode) {
        const supabase = getSupabaseBrowserClient();
        const { error } = (await supabase?.auth.updateUser({ password: newPassword })) ?? {};
        if (error) return { ok: false, error: error.message };
      } else {
        persistSnapshot((prev) => ({
          ...prev,
          passwords: {
            ...prev.passwords,
            [currentUser.email.toLowerCase()]: newPassword,
          },
        }));
      }
      appendSecurityLog(currentUser.id, "Ubah kata sandi", "Kata sandi akun berhasil diperbarui.");
      return { ok: true };
    },
    [appendSecurityLog, currentUser, isSupabaseMode, persistSnapshot]
  );

  const toggleMfa = useCallback(
    async (enable: boolean, otpCode: string) => {
      if (!currentUser) return { ok: false, error: "Sesi tidak ditemukan." };
      if (enable && !/^\d{6}$/.test(otpCode.trim())) {
        return { ok: false, error: "Masukkan 6 digit kode TOTP dari aplikasi autentikator." };
      }
      persistSnapshot((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === currentUser.id ? { ...u, mfa_enabled: enable } : u
        ),
      }));
      appendSecurityLog(
        currentUser.id,
        enable ? "MFA TOTP diaktifkan" : "MFA TOTP dinonaktifkan",
        "Pengaturan autentikasi dua faktor diperbarui."
      );
      return { ok: true };
    },
    [appendSecurityLog, currentUser, persistSnapshot]
  );

  // ===== Helpers Bisnis =====
  const getCertificateType = useCallback(
    (typeId: string) => db?.certificateTypes.find((t) => t.id === typeId),
    [db?.certificateTypes]
  );

  /**
   * Aturan Bisnis 8.6: Tombol Ajukan Perpanjangan hanya muncul untuk sertifikat berstatus
   * AKAN_JATUH_TEMPO atau KEDALUWARSA, belum memiliki order/pengajuan perpanjangan berjalan,
   * dan pengguna berperan Admin Perusahaan atau Staf.
   */
  const canRequestRenewal = useCallback(
    (cert: Certificate): boolean => {
      if (!currentUser || currentUser.role === "company_viewer") return false;
      if (!accessibleIdSet.has(cert.company_id)) return false;
      if (cert.status !== "AKAN_JATUH_TEMPO" && cert.status !== "KEDALUWARSA") return false;
      if (cert.renewal_in_progress) return false;
      const hasOpenRenewalSub = submissions.some(
        (s) =>
          s.renewal_of_certificate_id === cert.id &&
          s.status !== "DITOLAK"
      );
      return !hasOpenRenewalSub;
    },
    [accessibleIdSet, currentUser, submissions]
  );

  const createSignedDocumentUrl = useCallback(
    async (docId: string): Promise<{ ok: boolean; data?: SignedUrlResult; error?: string }> => {
      if (!currentUser || !db) {
        return { ok: false, error: "Sesi pengguna tidak valid." };
      }
      // Validasi berlapis: berada di cakupan perusahaan (sendiri/anak perusahaan) DAN visible_in_portal === true
      const doc = db.documents.find(
        (d) =>
          d.id === docId &&
          accessibleIdSet.has(d.company_id) &&
          d.visible_in_portal === true
      );
      if (!doc) {
        return {
          ok: false,
          error: "Dokumen tidak ditemukan atau tidak diizinkan untuk diakses melalui portal.",
        };
      }

      const expiresAtIso = new Date(Date.now() + 5 * 60 * 1000).toISOString();

      if (isSupabaseMode) {
        const supabase = getSupabaseBrowserClient();
        const bucket = doc.uploaded_side === "PORTAL" ? "submission-docs" : "certificate-docs";
        const { data, error } =
          (await supabase?.storage.from(bucket).createSignedUrl(doc.file_path, 300)) ?? {};
        if (error || !data?.signedUrl) {
          return { ok: false, error: "Gagal membuat tautan unduh aman." };
        }
        appendSecurityLog(currentUser.id, "Akses dokumen", `${doc.file_name} (signed URL 5 menit)`);
        return {
          ok: true,
          data: {
            url: data.signedUrl,
            expiresAtIso,
            fileName: doc.file_name,
            mime: doc.mime,
          },
        };
      }

      // Gunakan blob asli jika baru diunggah pada sesi ini, atau ambil berkas fisik dari Bridge Web Database
      let cachedUrl = uploadedBlobUrlsRef.current[doc.id];
      if (!cachedUrl && isBridgeMode) {
        try {
          const bridgeRes = await fetch(`/api/sync/documents/${encodeURIComponent(doc.id)}`, {
            cache: "no-store",
          });
          if (bridgeRes.ok) {
            const blob = await bridgeRes.blob();
            cachedUrl = URL.createObjectURL(blob);
            uploadedBlobUrlsRef.current[doc.id] = cachedUrl;
          }
        } catch {
          // Fallback ke PDF ringkasan jika file fisik belum diunggah di server
        }
      }

      const cert = db.certificates.find((c) => c.id === doc.certificate_id);
      const certType = cert ? getCertificateType(cert.certificate_type_id) : undefined;
      const url =
        cachedUrl ??
        URL.createObjectURL(
          buildSamplePdfBlob([
            "BKI KOMERSIL CABANG PONTIANAK - DOKUMEN PORTAL",
            `Perusahaan: ${company?.name ?? "-"}`,
            `Berkas: ${doc.file_name}`,
            `Kategori: ${doc.category}`,
            cert ? `Nomor Sertifikat: ${cert.certificate_number}` : "Lampiran Pengajuan (Submission)",
            certType ? `Jenis Sertifikasi: ${certType.name}` : "",
            cert ? `Objek / Lokasi: ${cert.object_description ?? "-"} (${cert.location ?? "-"})` : "",
            cert ? `Masa Berlaku: ${formatDateId(cert.issue_date)} s.d. ${formatDateId(cert.valid_until)}` : "",
            `Signed URL berlaku 5 menit hingga: ${formatDateTimeWib(expiresAtIso)}`,
          ].filter(Boolean))
        );

      // Catat bukti "dibaca" pada reminder sertifikat terkait & audit log (PRD 7)
      persistSnapshot((prev) => ({
        ...prev,
        reminders: prev.reminders.map((r) =>
          doc.certificate_id && r.certificate_id === doc.certificate_id && !r.read_at
            ? { ...r, read_at: new Date().toISOString() }
            : r
        ),
      }));
      appendSecurityLog(currentUser.id, "Unduh / pratinjau dokumen", doc.file_name);

      return {
        ok: true,
        data: {
          url,
          expiresAtIso,
          fileName: doc.file_name,
          mime: doc.mime,
        },
      };
    },
    [accessibleIdSet, appendSecurityLog, company?.name, currentUser, db, getCertificateType, isBridgeMode, isSupabaseMode, persistSnapshot]
  );

  // ===== My Company (PRD 6.3 + Anak Perusahaan) =====
  const createSubsidiaryCompany = useCallback(
    async (input: CreateSubsidiaryInput) => {
      if (!currentUser || !company || company.parent_company_id) {
        return {
          ok: false,
          error: "Hanya Admin Perusahaan Induk yang dapat menambahkan anak perusahaan.",
        };
      }
      if (currentUser.role !== "company_admin") {
        return { ok: false, error: "Hanya Admin Perusahaan yang dapat menambah anak perusahaan." };
      }
      const name = input.name.trim();
      const picName = input.pic_name.trim();
      const picEmail = input.pic_email.trim().toLowerCase();
      if (!name || !picName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(picEmail)) {
        return {
          ok: false,
          error: "Nama anak perusahaan, nama PIC, dan email PIC yang valid wajib diisi.",
        };
      }
      if (db?.users.some((u) => u.email.toLowerCase() === picEmail)) {
        return { ok: false, error: "Email PIC tersebut sudah terdaftar di portal." };
      }

      const nowIso = new Date().toISOString();
      const subCompanyId = makeId("comp-sub");
      const subCode =
        input.code?.trim() ||
        `${company.code ?? "CUST"}-SUB-${String(subsidiaries.length + 1).padStart(2, "0")}`;

      const newCompany: Company = {
        id: subCompanyId,
        parent_company_id: company.id,
        code: subCode,
        name,
        npwp: input.npwp?.trim() || null,
        address: input.address?.trim() || null,
        city: input.city?.trim() || null,
        province: input.province?.trim() || company.province || null,
        industry: input.industry?.trim() || company.industry || null,
        pic_name: picName,
        pic_title: input.pic_title?.trim() || "Penanggung Jawab Anak Perusahaan",
        pic_email: picEmail,
        pic_whatsapp: input.pic_whatsapp?.trim() || null,
        backup_pic_name: null,
        backup_pic_email: null,
        backup_pic_whatsapp: null,
        extra_reminder_emails: [],
        reminder_channels: ["EMAIL", "INAPP"],
        account_officer_id: company.account_officer_id,
        account_officer: company.account_officer ?? null,
        status: "aktif",
        updated_at: nowIso,
        version: 1,
      };

      const subAdminUser: PortalUser = {
        id: makeId("pu-sub"),
        company_id: subCompanyId,
        full_name: picName,
        email: picEmail,
        phone: input.pic_whatsapp?.trim() || null,
        role: "company_admin",
        status: "aktif",
        last_login_at: null,
        mfa_enabled: false,
        created_at: nowIso,
        updated_at: nowIso,
        version: 1,
      };

      const pwd = input.admin_password?.trim() || "BkiPortal#2026!";

      persistSnapshot(
        (prev) => ({
          ...prev,
          companies: [...prev.companies, newCompany],
          users: [...prev.users, subAdminUser],
          passwords: {
            ...prev.passwords,
            [picEmail]: pwd,
          },
        }),
        {
          toastTitle: `Anak perusahaan "${name}" ditambahkan`,
          toastDesc: `Kode ${subCode} · Akun admin ${picEmail} siap digunakan secara terisolasi.`,
        }
      );

      appendSecurityLog(currentUser.id, "Tambah anak perusahaan", `${name} (${subCode})`);
      return { ok: true, company: newCompany };
    },
    [appendSecurityLog, company, currentUser, db?.users, persistSnapshot, subsidiaries.length]
  );

  const updatePicContactWithOtp = useCallback(
    async (
      payload: {
        pic_name: string;
        pic_title: string;
        pic_email: string;
        pic_whatsapp: string;
        backup_pic_name: string;
        backup_pic_email: string;
        backup_pic_whatsapp: string;
      },
      otpCode: string
    ) => {
      if (!currentUser || currentUser.role !== "company_admin") {
        return { ok: false, error: "Hanya Admin Perusahaan yang dapat mengubah kontak PIC." };
      }
      if (!/^\d{6}$/.test(otpCode.trim())) {
        return { ok: false, error: "Kode OTP harus terdiri dari 6 digit angka." };
      }
      const nowIso = new Date().toISOString();
      persistSnapshot(
        (prev) => ({
          ...prev,
          companies: prev.companies.map((c) =>
            c.id === currentUser.company_id
              ? {
                ...c,
                pic_name: payload.pic_name.trim(),
                pic_title: payload.pic_title.trim(),
                pic_email: payload.pic_email.trim(),
                pic_whatsapp: payload.pic_whatsapp.trim(),
                backup_pic_name: payload.backup_pic_name.trim() || null,
                backup_pic_email: payload.backup_pic_email.trim() || null,
                backup_pic_whatsapp: payload.backup_pic_whatsapp.trim() || null,
                updated_at: nowIso,
                version: c.version + 1,
              }
              : c
          ),
        }),
        { toastTitle: "Kontak PIC diperbarui", toastDesc: "Perubahan kontak berlaku langsung setelah verifikasi OTP." }
      );
      appendSecurityLog(currentUser.id, "Verifikasi OTP & ubah kontak PIC", `Email PIC: ${payload.pic_email}`);
      return { ok: true };
    },
    [appendSecurityLog, currentUser, persistSnapshot]
  );

  const proposeCompanyLegalChange = useCallback(
    async (changes: Record<string, string>) => {
      if (!currentUser || currentUser.role !== "company_admin") {
        return { ok: false, error: "Hanya Admin Perusahaan yang dapat mengusulkan perubahan data." };
      }
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(changes)) {
        if (v.trim()) cleaned[k] = v.trim();
      }
      if (Object.keys(cleaned).length === 0) {
        return { ok: false, error: "Tidak ada perubahan data yang diisi." };
      }

      if (isSupabaseMode) {
        const supabase = getSupabaseBrowserClient();
        const { error } =
          (await supabase?.from("company_change_requests").insert({
            company_id: currentUser.company_id,
            requested_by: currentUser.id,
            changes: cleaned,
          })) ?? {};
        if (error) return { ok: false, error: error.message };
      }

      const newReq: CompanyChangeRequest = {
        id: makeId("ccr"),
        company_id: currentUser.company_id,
        requested_by: currentUser.id,
        changes: cleaned,
        status: "MENUNGGU",
        review_note: null,
        reviewed_at: null,
        created_at: new Date().toISOString(),
      };
      persistSnapshot((prev) => ({
        ...prev,
        changeRequests: [newReq, ...prev.changeRequests],
      }));
      appendSecurityLog(currentUser.id, "Usulan perubahan data legal", Object.keys(cleaned).join(", "));
      return { ok: true };
    },
    [appendSecurityLog, currentUser, isSupabaseMode, persistSnapshot]
  );

  const updateReminderPreferences = useCallback(
    async (channels: ReminderChannel[], extraEmails: string[]) => {
      if (!currentUser || currentUser.role !== "company_admin") {
        return { ok: false, error: "Hanya Admin Perusahaan yang dapat mengatur preferensi reminder." };
      }
      const cleanEmails = Array.from(
        new Set(extraEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))
      );
      if (cleanEmails.length > 5) {
        return { ok: false, error: "Penerima tambahan maksimal 5 alamat email." };
      }
      for (const em of cleanEmails) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
          return { ok: false, error: `Format email tidak valid: ${em}` };
        }
      }

      const mergedChannels = Array.from(new Set<ReminderChannel>([...channels, "INAPP"]));

      if (isSupabaseMode) {
        const supabase = getSupabaseBrowserClient();
        const { error } =
          (await supabase?.rpc("portal_update_reminder_prefs", {
            p_channels: mergedChannels,
            p_extra_emails: cleanEmails,
          })) ?? {};
        if (error) return { ok: false, error: error.message };
      }

      persistSnapshot((prev) => ({
        ...prev,
        companies: prev.companies.map((c) =>
          c.id === currentUser.company_id
            ? {
              ...c,
              reminder_channels: mergedChannels,
              extra_reminder_emails: cleanEmails,
              updated_at: new Date().toISOString(),
              version: c.version + 1,
            }
            : c
        ),
      }));
      appendSecurityLog(
        currentUser.id,
        "Ubah preferensi reminder",
        `Kanal: ${mergedChannels.join(", ")} · Email tambahan: ${cleanEmails.length}`
      );
      return { ok: true };
    },
    [appendSecurityLog, currentUser, isSupabaseMode, persistSnapshot]
  );

  const inviteCompanyUser = useCallback(
    async (fullName: string, emailInput: string, role: PortalRole) => {
      if (!currentUser || currentUser.role !== "company_admin") {
        return { ok: false, error: "Hanya Admin Perusahaan yang dapat mengundang pengguna." };
      }
      const email = emailInput.trim().toLowerCase();
      if (!fullName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { ok: false, error: "Masukkan nama lengkap dan alamat email perusahaan yang valid." };
      }
      if (db?.users.some((u) => u.email.toLowerCase() === email)) {
        return { ok: false, error: "Email tersebut sudah terdaftar pada portal." };
      }

      const token = `INV-${Math.random().toString(36).slice(2, 8).toUpperCase()}-2026`;
      const nowIso = new Date().toISOString();
      const expiresIso = new Date(Date.now() + 7 * 86_400_000).toISOString();
      const newUser: PortalUser = {
        id: makeId("pu"),
        company_id: currentUser.company_id,
        full_name: fullName.trim(),
        email,
        phone: null,
        role,
        status: "diundang",
        last_login_at: null,
        mfa_enabled: false,
        created_at: nowIso,
        updated_at: nowIso,
        version: 1,
      };

      persistSnapshot((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
        invitations: [
          {
            token,
            email,
            company_id: currentUser.company_id,
            full_name: fullName.trim(),
            role,
            expires_at: expiresIso,
            accepted_at: null,
          },
          ...prev.invitations,
        ],
      }));
      appendSecurityLog(currentUser.id, "Undang pengguna perusahaan", `${email} (${role})`);
      return { ok: true, token };
    },
    [appendSecurityLog, currentUser, db?.users, persistSnapshot]
  );

  const updateCompanyUserRole = useCallback(
    async (targetUserId: string, role: PortalRole) => {
      if (!currentUser || currentUser.role !== "company_admin") {
        return { ok: false, error: "Akses ditolak." };
      }
      if (targetUserId === currentUser.id && role !== "company_admin") {
        return { ok: false, error: "Anda tidak dapat menurunkan peran akun Anda sendiri." };
      }
      persistSnapshot((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === targetUserId && u.company_id === currentUser.company_id
            ? { ...u, role, updated_at: new Date().toISOString(), version: u.version + 1 }
            : u
        ),
      }));
      return { ok: true };
    },
    [currentUser, persistSnapshot]
  );

  const toggleCompanyUserStatus = useCallback(
    async (targetUserId: string) => {
      if (!currentUser || currentUser.role !== "company_admin") {
        return { ok: false, error: "Akses ditolak." };
      }
      if (targetUserId === currentUser.id) {
        return { ok: false, error: "Anda tidak dapat menonaktifkan akun Anda sendiri." };
      }
      persistSnapshot((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          if (u.id !== targetUserId || u.company_id !== currentUser.company_id) return u;
          const nextStatus = u.status === "nonaktif" ? "aktif" : "nonaktif";
          return { ...u, status: nextStatus, updated_at: new Date().toISOString() };
        }),
      }));
      return { ok: true };
    },
    [currentUser, persistSnapshot]
  );

  // ===== Submission & Lampiran (PRD 6.7) =====
  const saveSubmissionDraft = useCallback(
    async (input: SubmissionDraftInput) => {
      if (!currentUser || currentUser.role === "company_viewer") {
        return { ok: false, error: "Peran Viewer tidak memiliki hak membuat atau mengubah pengajuan." };
      }
      const nowIso = new Date().toISOString();
      const existing = input.id
        ? submissions.find((s) => s.id === input.id && accessibleIdSet.has(s.company_id))
        : undefined;

      if (existing && existing.status !== "DRAF" && existing.status !== "PERLU_PERBAIKAN") {
        return { ok: false, error: "Pengajuan yang sedang ditinjau tidak dapat diubah." };
      }

      const renewalOriginCert = input.renewal_of_certificate_id
        ? db?.certificates.find((c) => c.id === input.renewal_of_certificate_id)
        : undefined;
      const targetCompanyId =
        existing?.company_id ??
        renewalOriginCert?.company_id ??
        (input.company_id && accessibleIdSet.has(input.company_id)
          ? input.company_id
          : selectedCompanyId !== "ALL" && accessibleIdSet.has(selectedCompanyId)
            ? selectedCompanyId
            : currentUser.company_id);

      const poNumberClean = (input.po_number ?? input.form_data.nomor_po ?? "").trim() || null;
      const poDateClean = (input.po_date ?? input.form_data.tanggal_po ?? "").trim() || null;
      const mergedFormData: Record<string, string> = { ...input.form_data };
      if (poNumberClean) mergedFormData.nomor_po = poNumberClean;
      else delete mergedFormData.nomor_po;
      if (poDateClean) mergedFormData.tanggal_po = poDateClean;
      else delete mergedFormData.tanggal_po;

      if (isSupabaseMode) {
        const supabase = getSupabaseBrowserClient();
        if (!supabase) return { ok: false, error: "Koneksi Supabase belum siap." };
        if (existing) {
          const { data, error } = await supabase
            .from("submissions")
            .update({
              certificate_type_id: input.certificate_type_id,
              type: input.type,
              renewal_of_certificate_id:
                input.type === "PERPANJANGAN" ? input.renewal_of_certificate_id : null,
              object_description: input.object_description,
              location: input.location,
              preferred_date: input.preferred_date || null,
              field_contact_name: input.field_contact_name,
              field_contact_phone: input.field_contact_phone,
              po_number: poNumberClean,
              po_date: poDateClean,
              form_data: mergedFormData,
            })
            .eq("id", existing.id)
            .select("*")
            .single();
          if (error || !data) return { ok: false, error: error?.message ?? "Gagal menyimpan draf." };
          await loadSupabaseSnapshot(true);
          return { ok: true, submission: data as Submission };
        } else {
          const { data, error } = await supabase
            .from("submissions")
            .insert({
              company_id: targetCompanyId,
              certificate_type_id: input.certificate_type_id,
              type: input.type,
              renewal_of_certificate_id:
                input.type === "PERPANJANGAN" ? input.renewal_of_certificate_id : null,
              status: "DRAF",
              object_description: input.object_description,
              location: input.location,
              preferred_date: input.preferred_date || null,
              field_contact_name: input.field_contact_name,
              field_contact_phone: input.field_contact_phone,
              po_number: poNumberClean,
              po_date: poDateClean,
              form_data: mergedFormData,
            })
            .select("*")
            .single();
          if (error || !data) return { ok: false, error: error?.message ?? "Gagal membuat draf." };
          await loadSupabaseSnapshot(true);
          return { ok: true, submission: data as Submission };
        }
      }

      const year = todayWib.slice(0, 4);
      const nextSeq = (db?.submissions.length ?? 0) + 125;
      const saved: Submission = existing
        ? {
          ...existing,
          certificate_type_id: input.certificate_type_id,
          type: input.type,
          renewal_of_certificate_id:
            input.type === "PERPANJANGAN" ? input.renewal_of_certificate_id : null,
          object_description: input.object_description,
          location: input.location,
          preferred_date: input.preferred_date || null,
          field_contact_name: input.field_contact_name,
          field_contact_phone: input.field_contact_phone,
          po_number: poNumberClean,
          po_date: poDateClean,
          form_data: mergedFormData,
          updated_at: nowIso,
          version: existing.version + 1,
        }
        : {
          id: makeId("sub"),
          number: `SUB-${year}-${String(nextSeq).padStart(6, "0")}`,
          company_id: targetCompanyId,
          certificate_type_id: input.certificate_type_id,
          type: input.type,
          renewal_of_certificate_id:
            input.type === "PERPANJANGAN" ? input.renewal_of_certificate_id : null,
          status: "DRAF",
          object_description: input.object_description,
          location: input.location,
          preferred_date: input.preferred_date || null,
          field_contact_name: input.field_contact_name,
          field_contact_phone: input.field_contact_phone,
          po_number: poNumberClean,
          po_date: poDateClean,
          form_data: mergedFormData,
          review_note: null,
          submitted_at: null,
          submitted_by: null,
          reviewed_at: null,
          created_at: nowIso,
          updated_at: nowIso,
          version: 1,
        };

      persistSnapshot((prev) => ({
        ...prev,
        submissions: existing
          ? prev.submissions.map((s) => (s.id === saved.id ? saved : s))
          : [saved, ...prev.submissions],
      }));

      return { ok: true, submission: saved };
    },
    [
      accessibleIdSet,
      currentUser,
      db?.certificates,
      db?.submissions,
      isSupabaseMode,
      loadSupabaseSnapshot,
      persistSnapshot,
      selectedCompanyId,
      submissions,
      todayWib,
    ]
  );

  const uploadSubmissionDocument = useCallback(
    async (submissionId: string, documentKey: string, file: File) => {
      if (!currentUser || currentUser.role === "company_viewer") {
        return { ok: false, error: "Akses unggah ditolak untuk peran Viewer." };
      }
      if (!ALLOWED_UPLOAD_MIMES.includes(file.type)) {
        return {
          ok: false,
          error: "Format berkas tidak didukung. Unggah berkas PDF, JPG, atau PNG.",
        };
      }
      if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
        return {
          ok: false,
          error: "Ukuran berkas melebihi batas maksimum 20 MB per berkas.",
        };
      }

      const sub = submissions.find((s) => s.id === submissionId);
      if (!sub || (sub.status !== "DRAF" && sub.status !== "PERLU_PERBAIKAN")) {
        return { ok: false, error: "Pengajuan tidak dalam status Draf atau Perlu Perbaikan." };
      }

      const docId = makeId("doc");
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const filePath = `${sub.company_id}/${submissionId}/${docId}-${safeName}`;

      if (isSupabaseMode) {
        const supabase = getSupabaseBrowserClient();
        const { error: upErr } =
          (await supabase?.storage.from("submission-docs").upload(filePath, file)) ?? {};
        if (upErr) return { ok: false, error: upErr.message };
        const { data: insertedDoc, error: metaErr } =
          (await supabase
            ?.from("certificate_documents")
            .insert({
              company_id: sub.company_id,
              certificate_id: sub.renewal_of_certificate_id,
              submission_id: submissionId,
              category: "DIUNGGAH_CUSTOMER",
              file_path: filePath,
              file_name: file.name,
              mime: file.type,
              size_bytes: file.size,
              visible_in_portal: true,
              uploaded_side: "PORTAL",
            })
            .select("*")
            .single()) ?? {};
        if (metaErr || !insertedDoc) {
          return { ok: false, error: metaErr?.message ?? "Gagal menyimpan metadata dokumen." };
        }
        await loadSupabaseSnapshot(true);
        return { ok: true, doc: insertedDoc as CertificateDocument };
      } else {
        uploadedBlobUrlsRef.current[docId] = URL.createObjectURL(file);
        try {
          const contentBase64 = await fileToBase64(file);
          uploadedFilesBase64Ref.current[docId] = {
            file_name: file.name,
            mime: file.type,
            content_base64: contentBase64,
            category: documentKey === "dokumen_po" ? "PO" : "DIUNGGAH_CUSTOMER",
          };
        } catch {
          // Abaikan jika gagal encode base64
        }
      }

      const newDoc: CertificateDocument = {
        id: docId,
        company_id: sub.company_id,
        certificate_id: sub.renewal_of_certificate_id,
        submission_id: submissionId,
        order_id: null,
        document_key: documentKey,
        category: documentKey === "dokumen_po" ? "PO" : "DIUNGGAH_CUSTOMER",
        file_path: filePath,
        file_name: file.name,
        mime: file.type,
        size_bytes: file.size,
        version_no: 1,
        visible_in_portal: true,
        uploaded_side: "PORTAL",
        created_at: new Date().toISOString(),
      };

      persistSnapshot((prev) => ({
        ...prev,
        documents: [
          newDoc,
          ...prev.documents.filter(
            (d) => !(d.submission_id === submissionId && d.document_key === documentKey)
          ),
        ],
      }));

      return { ok: true, doc: newDoc };
    },
    [currentUser, isSupabaseMode, loadSupabaseSnapshot, persistSnapshot, submissions]
  );

  const removeSubmissionDocument = useCallback(
    async (docId: string) => {
      if (!currentUser || currentUser.role === "company_viewer") {
        return { ok: false, error: "Akses ditolak." };
      }
      persistSnapshot((prev) => ({
        ...prev,
        documents: prev.documents.filter(
          (d) => !(d.id === docId && accessibleIdSet.has(d.company_id) && d.uploaded_side === "PORTAL")
        ),
      }));
      return { ok: true };
    },
    [accessibleIdSet, currentUser, persistSnapshot]
  );

  const submitSubmission = useCallback(
    async (submissionId: string) => {
      if (!currentUser || currentUser.role === "company_viewer") {
        return { ok: false, error: "Peran Viewer tidak dapat mengirim pengajuan." };
      }
      const sub = submissions.find((s) => s.id === submissionId);
      if (!sub) return { ok: false, error: "Pengajuan tidak ditemukan." };
      if (sub.status !== "DRAF" && sub.status !== "PERLU_PERBAIKAN") {
        return { ok: false, error: "Pengajuan sudah dikirim sebelumnya." };
      }

      const certType = getCertificateType(sub.certificate_type_id);
      const attachedDocs = documents.filter((d) => d.submission_id === submissionId);
      if (certType) {
        const missing = certType.required_documents.filter(
          (req) => req.required && !attachedDocs.some((d) => d.document_key === req.key)
        );
        if (missing.length > 0) {
          return {
            ok: false,
            error: `Dokumen wajib belum lengkap: ${missing.map((m) => m.label).join(", ")}`,
          };
        }
      }

      const poNumberClean = (sub.po_number ?? sub.form_data?.nomor_po ?? "").trim() || null;
      const poDateClean = (sub.po_date ?? sub.form_data?.tanggal_po ?? "").trim() || null;
      const syncedFormData: Record<string, string> = { ...(sub.form_data ?? {}) };
      if (poNumberClean) syncedFormData.nomor_po = poNumberClean;
      if (poDateClean) syncedFormData.tanggal_po = poDateClean;

      if (isSupabaseMode) {
        const supabase = getSupabaseBrowserClient();
        const { error } =
          (await supabase?.rpc("portal_submit_submission", { p_id: submissionId })) ?? {};
        if (error) return { ok: false, error: error.message };
      }

      if (isBridgeMode) {
        const isRevision = sub.status === "PERLU_PERBAIKAN";
        const cachedPayloads = attachedDocs
          .map((d) => ({ doc: d, filePayload: uploadedFilesBase64Ref.current[d.id] }))
          .filter((item) => Boolean(item.filePayload));

        const primaryDoc = cachedPayloads[0]?.filePayload;
        const pushRes = await fetch("/api/sync/push", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event: isRevision ? "submission.updated" : "submission.created",
            data: {
              id: sub.id,
              number: sub.number,
              company_id: sub.company_id,
              certificate_type_id: sub.certificate_type_id,
              type: sub.type,
              renewal_of_certificate_id: sub.renewal_of_certificate_id,
              object_description: sub.object_description,
              location: sub.location,
              preferred_date: sub.preferred_date,
              field_contact_name: sub.field_contact_name,
              field_contact_phone: sub.field_contact_phone,
              po_number: poNumberClean,
              po_date: poDateClean,
              po_notes: syncedFormData.catatan_tambahan ?? null,
              form_data: syncedFormData,
              document: primaryDoc,
              portal_user_id: currentUser.id,
              submitted_by_email: currentUser.email,
              submitted_by_name: currentUser.full_name,
            },
          }),
        });
        if (!pushRes.ok) {
          const errPayload = await pushRes.json().catch(() => null);
          return {
            ok: false,
            error:
              errPayload?.error ??
              "Gagal menyinkronkan pengajuan ke Web Database BKI.",
          };
        }

        const extraPayloads = isRevision ? cachedPayloads : cachedPayloads.slice(1);
        for (const extra of extraPayloads) {
          if (!extra.filePayload) continue;
          await fetch("/api/sync/push", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              event: "document.uploaded",
              data: {
                submission_id: sub.id,
                company_id: sub.company_id,
                file_name: extra.filePayload.file_name,
                mime: extra.filePayload.mime,
                content_base64: extra.filePayload.content_base64,
                category: extra.filePayload.category,
                portal_user_id: currentUser.id,
                submitted_by_email: currentUser.email,
                submitted_by_name: currentUser.full_name,
              },
            }),
          }).catch(() => undefined);
        }
      }

      const nowIso = new Date().toISOString();
      persistSnapshot(
        (prev) => {
          const nextCerts = sub.renewal_of_certificate_id
            ? prev.certificates.map((c) =>
              c.id === sub.renewal_of_certificate_id
                ? {
                  ...c,
                  renewal_in_progress: true,
                  status: "DALAM_PERPANJANGAN" as CertStatus,
                  updated_at: nowIso,
                }
                : c
            )
            : prev.certificates;

          const subCompany = prev.companies.find((c) => c.id === sub.company_id);
          const recipientCompanyIds = new Set<string>([sub.company_id]);
          if (subCompany?.parent_company_id) {
            recipientCompanyIds.add(subCompany.parent_company_id);
          }
          const companyActiveUsers = prev.users.filter(
            (u) => recipientCompanyIds.has(u.company_id) && u.status === "aktif"
          );
          const newNotifs: PortalNotification[] = companyActiveUsers.map((u) => ({
            id: makeId("notif"),
            audience: "PORTAL",
            company_id: u.company_id,
            user_id: u.id,
            type: "SUBMISSION",
            title: `Pengajuan ${sub.number} berhasil dikirim ke BKI Komersil`,
            body: `${certType?.name ?? "Sertifikasi"} — ${sub.object_description ?? ""}`,
            link: `/submission`,
            entity: "submissions",
            entity_id: sub.id,
            created_at: nowIso,
            read_at: null,
          }));

          return {
            ...prev,
            certificates: nextCerts,
            submissions: prev.submissions.map((s) =>
              s.id === submissionId
                ? {
                  ...s,
                  status: "DIKIRIM",
                  po_number: poNumberClean,
                  po_date: poDateClean,
                  form_data: syncedFormData,
                  submitted_at: nowIso,
                  submitted_by: currentUser.id,
                  updated_at: nowIso,
                  version: s.version + 1,
                }
                : s
            ),
            notifications: [...newNotifs, ...prev.notifications],
          };
        },
        {
          flashed: [submissionId, ...(sub.renewal_of_certificate_id ? [sub.renewal_of_certificate_id] : [])],
          toastTitle: `Pengajuan ${sub.number} terkirim`,
          toastDesc: "Telah masuk ke antrean Permintaan Masuk staf BKI Komersil secara realtime.",
        }
      );

      appendSecurityLog(currentUser.id, "Kirim Submission", `${sub.number} (${sub.type})`);
      if (isBridgeMode) {
        void loadBridgeSnapshot(true);
      }
      return { ok: true };
    },
    [
      appendSecurityLog,
      currentUser,
      documents,
      getCertificateType,
      isBridgeMode,
      isSupabaseMode,
      loadBridgeSnapshot,
      persistSnapshot,
      submissions,
    ]
  );

  const submitOrderPo = useCallback(
    async (input: OrderPoInput) => {
      if (!currentUser || currentUser.role === "company_viewer") {
        return { ok: false, error: "Peran Viewer tidak dapat mengirim atau mengunggah Purchase Order." };
      }

      const cleanPoNumber = input.poNumber.trim();
      const cleanPoDate = input.poDate.trim();
      if (!cleanPoNumber || !cleanPoDate) {
        return { ok: false, error: "Nomor PO dan Tanggal PO wajib diisi." };
      }

      const targetOrder = orders.find(
        (o) => o.id === input.orderId && accessibleIdSet.has(o.company_id)
      );
      if (!targetOrder) {
        return { ok: false, error: "Order tidak ditemukan atau tidak termasuk cakupan perusahaan Anda." };
      }
      if (targetOrder.status === "SELESAI" || targetOrder.status === "DIBATALKAN") {
        return { ok: false, error: "Order sudah selesai atau dibatalkan sehingga PO tidak dapat diperbarui." };
      }

      const file = input.file ?? null;
      if (file) {
        if (!ALLOWED_UPLOAD_MIMES.includes(file.type)) {
          return {
            ok: false,
            error: "Format berkas PO tidak didukung. Unggah berkas PDF, JPG, atau PNG.",
          };
        }
        if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
          return {
            ok: false,
            error: "Ukuran berkas PO melebihi batas maksimum 20 MB.",
          };
        }
      }

      const docId = makeId("doc");
      const safeName = file ? file.name.replace(/[^a-zA-Z0-9._-]/g, "_") : null;
      const filePath =
        file && safeName ? `${targetOrder.company_id}/po/${targetOrder.id}/${docId}-${safeName}` : null;

      if (isSupabaseMode) {
        const supabase = getSupabaseBrowserClient();
        if (!supabase) return { ok: false, error: "Koneksi Supabase belum siap." };
        if (file && filePath) {
          const { error: upErr } = await supabase.storage
            .from("submission-docs")
            .upload(filePath, file);
          if (upErr) return { ok: false, error: upErr.message };
        }
        const { error: rpcErr } = await supabase.rpc("portal_submit_order_po", {
          p_order_id: targetOrder.id,
          p_po_number: cleanPoNumber,
          p_po_date: cleanPoDate,
          p_file_path: filePath,
          p_file_name: file?.name ?? null,
          p_mime: file?.type ?? null,
          p_size_bytes: file?.size ?? null,
        });
        if (rpcErr) return { ok: false, error: rpcErr.message };
        await loadSupabaseSnapshot(true);
        appendSecurityLog(currentUser.id, "Kirim PO Order", `${targetOrder.number ?? targetOrder.id} · ${cleanPoNumber}`);
        return { ok: true };
      }

      if (isBridgeMode) {
        let docPayload:
          | { file_name: string; mime: string; content_base64: string }
          | undefined;
        if (file) {
          try {
            docPayload = {
              file_name: file.name,
              mime: file.type,
              content_base64: await fileToBase64(file),
            };
          } catch {
            return { ok: false, error: "Gagal membaca berkas PO untuk dikirim ke Web Database." };
          }
        }

        const pushRes = await fetch("/api/sync/push", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event: "po.submitted",
            data: {
              order_id: targetOrder.id,
              order_number: targetOrder.number,
              submission_id: targetOrder.submission_id,
              company_id: targetOrder.company_id,
              po_number: cleanPoNumber,
              po_date: cleanPoDate,
              po_amount: input.poAmount?.trim() || null,
              po_notes: input.note?.trim() || null,
              document: docPayload,
              portal_user_id: currentUser.id,
              submitted_by_email: currentUser.email,
              submitted_by_name: currentUser.full_name,
            },
          }),
        });
        if (!pushRes.ok) {
          const errPayload = await pushRes.json().catch(() => null);
          return {
            ok: false,
            error:
              errPayload?.error ??
              "Gagal mengirim Purchase Order ke Web Database BKI.",
          };
        }
      }

      if (file) {
        uploadedBlobUrlsRef.current[docId] = URL.createObjectURL(file);
      }

      const nowIso = new Date().toISOString();
      const poAmountClean = input.poAmount?.trim() || targetOrder.po_amount || null;
      const poNotesClean = input.note?.trim() || targetOrder.po_notes || null;
      const poNote =
        input.note?.trim() ||
        `Purchase Order ${cleanPoNumber} (${cleanPoDate})${file ? ` dengan lampiran ${file.name}` : ""} dikirim oleh ${currentUser.full_name}.`;

      persistSnapshot(
        (prev) => {
          const nextDocs =
            file && filePath
              ? [
                {
                  id: docId,
                  company_id: targetOrder.company_id,
                  certificate_id: targetOrder.resulting_certificate_id,
                  submission_id: targetOrder.submission_id,
                  order_id: targetOrder.id,
                  document_key: "dokumen_po",
                  category: "PO" as const,
                  file_path: filePath,
                  file_name: file.name,
                  mime: file.type,
                  size_bytes: file.size,
                  version_no: 1,
                  visible_in_portal: true,
                  uploaded_side: "PORTAL" as const,
                  created_at: nowIso,
                },
                ...prev.documents.filter(
                  (d) => !(d.order_id === targetOrder.id && d.document_key === "dokumen_po")
                ),
              ]
              : prev.documents;

          const resolvedPoDocId = file ? docId : targetOrder.po_document_id ?? null;
          const maxHistId = prev.orderHistory.reduce((m, h) => Math.max(m, h.id), 0);

          const ordCompany = prev.companies.find((c) => c.id === targetOrder.company_id);
          const recipientCompanyIds = new Set<string>([targetOrder.company_id]);
          if (ordCompany?.parent_company_id) {
            recipientCompanyIds.add(ordCompany.parent_company_id);
          }
          const newNotifs: PortalNotification[] = prev.users
            .filter((u) => recipientCompanyIds.has(u.company_id) && u.status === "aktif")
            .map((u) => ({
              id: makeId("notif"),
              audience: "PORTAL",
              company_id: u.company_id,
              user_id: u.id,
              type: "ORDER",
              title: `PO ${cleanPoNumber} dikirim untuk Order ${targetOrder.number ?? targetOrder.id}`,
              body: poNote,
              link: "/order",
              entity: "orders",
              entity_id: targetOrder.id,
              created_at: nowIso,
              read_at: null,
            }));

          return {
            ...prev,
            documents: nextDocs,
            orders: prev.orders.map((o) =>
              o.id === targetOrder.id
                ? {
                  ...o,
                  po_number: cleanPoNumber,
                  po_date: cleanPoDate,
                  po_amount: poAmountClean,
                  po_notes: poNotesClean,
                  po_status: "PO_DIKIRIM" as PoStatus,
                  po_document_id: resolvedPoDocId,
                  updated_at: nowIso,
                  version: o.version + 1,
                }
                : o
            ),
            submissions: prev.submissions.map((s) =>
              s.id === targetOrder.submission_id
                ? {
                  ...s,
                  po_number: cleanPoNumber,
                  po_date: cleanPoDate,
                  form_data: {
                    ...(s.form_data ?? {}),
                    nomor_po: cleanPoNumber,
                    tanggal_po: cleanPoDate,
                  },
                  updated_at: nowIso,
                  version: s.version + 1,
                }
                : s
            ),
            orderHistory: [
              ...prev.orderHistory,
              {
                id: maxHistId + 1,
                order_id: targetOrder.id,
                from_status: targetOrder.status,
                to_status: targetOrder.status,
                note: poNote,
                visible_in_portal: true,
                changed_at: nowIso,
              },
            ],
            notifications: [...newNotifs, ...prev.notifications],
          };
        },
        {
          flashed: [targetOrder.id],
          toastTitle: `PO ${cleanPoNumber} berhasil dikirim`,
          toastDesc: "Dokumen & nomor PO diteruskan ke tim BKI Komersil untuk verifikasi order.",
        }
      );

      appendSecurityLog(
        currentUser.id,
        "Kirim PO Order",
        `${targetOrder.number ?? targetOrder.id} · ${cleanPoNumber}`
      );
      if (isBridgeMode) {
        void loadBridgeSnapshot(true);
      }
      return { ok: true };
    },
    [
      accessibleIdSet,
      appendSecurityLog,
      currentUser,
      isBridgeMode,
      isSupabaseMode,
      loadBridgeSnapshot,
      loadSupabaseSnapshot,
      orders,
      persistSnapshot,
    ]
  );

  // ===== Notifikasi =====
  const markNotificationRead = useCallback(
    async (notifId: string) => {
      if (!currentUser) return;
      const nowIso = new Date().toISOString();
      const target = notifications.find((n) => n.id === notifId);
      const effectiveReadAt = target?.read_at || nowIso;

      saveNotifReadEntries({ [notifId]: effectiveReadAt });

      persistSnapshot((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === notifId ? { ...n, read_at: n.read_at || effectiveReadAt } : n
        ),
        reminders:
          target?.entity === "certificates" && target.entity_id
            ? prev.reminders.map((r) =>
              r.certificate_id === target.entity_id && !r.read_at
                ? { ...r, read_at: effectiveReadAt }
                : r
            )
            : prev.reminders,
      }));

      if (isSupabaseMode) {
        const supabase = getSupabaseBrowserClient();
        const { data: authData } = (await supabase?.auth.getUser()) ?? { data: { user: null } };
        if (authData?.user && supabase) {
          await supabase.from("notifications").update({ read_at: effectiveReadAt }).eq("id", notifId);
        } else {
          await fetch("/api/supabase-portal/notifications", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: notifId }),
          }).catch(() => null);
        }
      }
    },
    [currentUser, isSupabaseMode, notifications, persistSnapshot]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!currentUser) return;
    const nowIso = new Date().toISOString();
    const readEntries: Record<string, string> = {};
    const targetIds = new Set<string>();
    for (const n of notifications) {
      targetIds.add(n.id);
      if (!n.read_at) {
        readEntries[n.id] = nowIso;
      }
    }
    if (Object.keys(readEntries).length > 0) {
      saveNotifReadEntries(readEntries);
    }

    persistSnapshot((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        (targetIds.has(n.id) || n.user_id === currentUser.id) && !n.read_at
          ? { ...n, read_at: nowIso }
          : n
      ),
    }));

    if (isSupabaseMode) {
      const supabase = getSupabaseBrowserClient();
      const { data: authData } = (await supabase?.auth.getUser()) ?? { data: { user: null } };
      if (authData?.user && supabase) {
        await supabase
          .from("notifications")
          .update({ read_at: nowIso })
          .eq("user_id", currentUser.id)
          .is("read_at", null);
      } else {
        await fetch("/api/supabase-portal/notifications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ all: true }),
        }).catch(() => null);
      }
    }
  }, [currentUser, isSupabaseMode, notifications, persistSnapshot]);

  const refreshData = useCallback(async () => {
    setConnectionState("reconnecting");
    if (isSupabaseMode) {
      await loadSupabaseSnapshot(false);
      setPendingExternalUpdate(false);
      return;
    }
    if (isBridgeMode) {
      await loadBridgeSnapshot(false);
      setPendingExternalUpdate(false);
      return;
    }
    try {
      const raw = localStorage.getItem(STORAGE_DB_KEY);
      if (raw) {
        setDb(JSON.parse(raw) as LocalDatabaseSnapshot);
      }
    } catch {
      // ignore
    }
    setPendingExternalUpdate(false);
    window.setTimeout(() => setConnectionState(navigator.onLine ? "live" : "offline"), 400);
  }, [isBridgeMode, isSupabaseMode, loadBridgeSnapshot, loadSupabaseSnapshot]);

  // ===== Simulasi Realtime Staf Internal BKI (Untuk Verifikasi Kriteria 12.2, 12.3, 12.7) =====
  const simulateStaffUpdateValidity = useCallback(
    (certId?: string) => {
      if (!currentUser || !db) return;
      const target =
        certificates.find((c) => c.id === certId) ??
        certificates.find((c) => c.status === "AKAN_JATUH_TEMPO" || c.status === "KEDALUWARSA") ??
        certificates[0];
      if (!target) return;

      const newValidUntil = addMonthsYmd(todayWib, 12);
      const certType = getCertificateType(target.certificate_type_id);
      const nextStatus = computeExpectedCertStatus(
        { ...target, valid_until: newValidUntil, renewal_in_progress: false },
        certType?.expiring_threshold_days ?? 90,
        todayWib
      );
      const nowIso = new Date().toISOString();

      persistSnapshot(
        (prev) => {
          const companyUsersList = prev.users.filter(
            (u) => u.company_id === currentUser.company_id && u.status === "aktif"
          );
          const newNotifs: PortalNotification[] = companyUsersList.map((u) => ({
            id: makeId("notif"),
            audience: "PORTAL",
            company_id: currentUser.company_id,
            user_id: u.id,
            type: "SERTIFIKAT",
            title: "Data sertifikat diperbarui oleh staf BKI",
            body: `${target.certificate_number} kini berlaku s.d. ${formatDateId(newValidUntil)} (${nextStatus}).`,
            link: `/sertifikat/${target.id}`,
            entity: "certificates",
            entity_id: target.id,
            created_at: nowIso,
            read_at: null,
          }));
          return {
            ...prev,
            certificates: prev.certificates.map((c) =>
              c.id === target.id
                ? {
                  ...c,
                  valid_until: newValidUntil,
                  renewal_in_progress: false,
                  status: nextStatus,
                  updated_at: nowIso,
                  version: c.version + 1,
                }
                : c
            ),
            notifications: [...newNotifs, ...prev.notifications],
          };
        },
        {
          flashed: [target.id],
          toastTitle: "Pembaruan Realtime (< 1 dtk)",
          toastDesc: `Masa berlaku ${target.certificate_number} diperbarui menjadi ${formatDateId(newValidUntil)}.`,
        }
      );
      notifyToast({
        title: "Pembaruan Realtime dari Staf BKI",
        description: `${target.certificate_number} kini berstatus ${nextStatus} (s.d. ${formatDateId(newValidUntil)}).`,
        tone: "success",
      });
    },
    [certificates, currentUser, db, getCertificateType, notifyToast, persistSnapshot, todayWib]
  );

  const simulateIncomingReminderH30 = useCallback(
    (certId?: string) => {
      if (!currentUser) return;
      const target =
        certificates.find((c) => c.id === certId) ??
        certificates.find((c) => c.status === "AKAN_JATUH_TEMPO") ??
        certificates[0];
      if (!target) return;

      const certType = getCertificateType(target.certificate_type_id);
      const nowIso = new Date().toISOString();
      const remId = makeId("rem");

      persistSnapshot(
        (prev) => {
          const companyUsersList = prev.users.filter(
            (u) => u.company_id === currentUser.company_id && u.status === "aktif"
          );
          const newNotifs: PortalNotification[] = companyUsersList.map((u) => ({
            id: makeId("notif"),
            audience: "PORTAL",
            company_id: currentUser.company_id,
            user_id: u.id,
            type: "REMINDER",
            title: `Pengingat H-30: ${certType?.name ?? "Sertifikat"}`,
            body: `Nomor ${target.certificate_number} akan berakhir pada ${formatDateId(target.valid_until)}.`,
            link: `/sertifikat/${target.id}`,
            entity: "certificates",
            entity_id: target.id,
            created_at: nowIso,
            read_at: null,
          }));
          return {
            ...prev,
            reminders: [
              {
                id: remId,
                certificate_id: target.id,
                company_id: currentUser.company_id,
                offset_days: -30,
                channel: "INAPP",
                scheduled_at: nowIso,
                sent_at: nowIso,
                read_at: null,
                status: "TERKIRIM",
                subject: `Pengingat H-30: ${target.certificate_number}`,
                rendered_body: `Sertifikat ${target.certificate_number} akan berakhir pada ${formatDateId(target.valid_until)}.`,
              },
              ...prev.reminders,
            ],
            notifications: [...newNotifs, ...prev.notifications],
          };
        },
        {
          flashed: [target.id],
          toastTitle: "Reminder H-30 Masuk",
          toastDesc: `${target.certificate_number} tercatat di timeline & lonceng notifikasi.`,
        }
      );
      notifyToast({
        title: `Pengingat H-30 · ${target.certificate_number}`,
        description: "Tercatat otomatis pada Timeline Sertifikat dan lonceng Notifikasi.",
        tone: "warning",
      });
    },
    [certificates, currentUser, getCertificateType, notifyToast, persistSnapshot]
  );

  const simulateAdvanceActiveOrder = useCallback(
    (orderId?: string) => {
      if (!currentUser) return;
      const targetOrder =
        orders.find((o) => o.id === orderId) ??
        orders.find((o) => o.status !== "SELESAI" && o.status !== "DIBATALKAN");
      if (!targetOrder) {
        notifyToast({
          title: "Tidak ada order berjalan",
          description: "Semua order saat ini sudah berstatus Selesai.",
          tone: "info",
        });
        return;
      }

      const flow: OrderStatus[] = [
        "DITERIMA",
        "PENJADWALAN",
        "PEMERIKSAAN",
        "PENERBITAN",
        "SELESAI",
      ];
      const idx = flow.indexOf(targetOrder.status);
      const nextStatus = flow[Math.min(flow.length - 1, idx + 1)];
      const nowIso = new Date().toISOString();

      persistSnapshot(
        (prev) => {
          const sub = prev.submissions.find((s) => s.id === targetOrder.submission_id);
          const certType = prev.certificateTypes.find(
            (t) => t.id === targetOrder.certificate_type_id
          );
          let nextCerts = [...prev.certificates];
          let nextDocs = [...prev.documents];
          let resultingCertId = targetOrder.resulting_certificate_id;

          // Kriteria 12.7: Saat order SELESAI, sertifikat baru terbit otomatis & sertifikat lama -> DIPERPANJANG
          if (nextStatus === "SELESAI" && !resultingCertId) {
            const newCertId = makeId("cert");
            resultingCertId = newCertId;
            const validityMonths = certType?.default_validity_months ?? 12;
            const validUntil = addMonthsYmd(todayWib, validityMonths);
            const seq = String(prev.certificates.length + 600).padStart(4, "0");
            const newCertNumber = `BKI-PTK/${certType?.code ?? "KOM"}/${todayWib.slice(0, 4)}/${seq}`;

            const newCert: Certificate = {
              id: newCertId,
              company_id: targetOrder.company_id,
              certificate_type_id: targetOrder.certificate_type_id,
              certificate_number: newCertNumber,
              object_description: sub?.object_description ?? "Instalasi Terverifikasi BKI Komersil",
              location: sub?.location ?? company?.city ?? "Pontianak, Kalimantan Barat",
              issue_date: todayWib,
              valid_until: validUntil,
              next_inspection_date: certType?.has_periodic_inspection
                ? addMonthsYmd(todayWib, certType.inspection_interval_months ?? 12)
                : null,
              status: "AKTIF",
              renewed_from_id: sub?.renewal_of_certificate_id ?? null,
              superseded_by_id: null,
              renewal_in_progress: false,
              revoked_at: null,
              revoked_reason: null,
              account_officer_id: targetOrder.account_officer_id,
              source: "portal",
              created_at: nowIso,
              updated_at: nowIso,
              version: 1,
            };

            if (sub?.renewal_of_certificate_id) {
              nextCerts = nextCerts.map((c) =>
                c.id === sub.renewal_of_certificate_id
                  ? {
                    ...c,
                    superseded_by_id: newCertId,
                    renewal_in_progress: false,
                    status: "DIPERPANJANG" as CertStatus,
                    updated_at: nowIso,
                    version: c.version + 1,
                  }
                  : c
              );
            }
            nextCerts = [newCert, ...nextCerts];
            nextDocs = [
              {
                id: makeId("doc"),
                company_id: targetOrder.company_id,
                certificate_id: newCertId,
                submission_id: targetOrder.submission_id,
                order_id: targetOrder.id,
                category: "SERTIFIKAT",
                file_path: `${targetOrder.company_id}/${newCertId}/sertifikat-${seq}.pdf`,
                file_name: `Sertifikat_${certType?.code ?? "BKI"}_${seq}.pdf`,
                mime: "application/pdf",
                size_bytes: 1_540_000,
                version_no: 1,
                visible_in_portal: true,
                uploaded_side: "STAFF",
                created_at: nowIso,
              },
              ...nextDocs,
            ];
          }

          const maxHistId = prev.orderHistory.reduce((m, h) => Math.max(m, h.id), 0);
          const histNote =
            nextStatus === "SELESAI"
              ? "Sertifikat baru resmi diterbitkan dan sertifikat lama ditandai Diperpanjang."
              : nextStatus === "PENJADWALAN"
                ? "Purchase Order (PO) diverifikasi dan order memasuki tahap Penjadwalan surveyor."
                : `Tahap order diperbarui oleh staf BKI Komersil ke ${nextStatus}.`;

          const ordCompany = prev.companies.find((c) => c.id === targetOrder.company_id);
          const recipientCompanyIds = new Set<string>([targetOrder.company_id]);
          if (ordCompany?.parent_company_id) {
            recipientCompanyIds.add(ordCompany.parent_company_id);
          }
          const companyUsersList = prev.users.filter(
            (u) => recipientCompanyIds.has(u.company_id) && u.status === "aktif"
          );
          const newNotifs: PortalNotification[] = companyUsersList.map((u) => ({
            id: makeId("notif"),
            audience: "PORTAL",
            company_id: u.company_id,
            user_id: u.id,
            type: "ORDER",
            title: `Order ${targetOrder.number}: ${nextStatus}`,
            body: histNote,
            link: `/order`,
            entity: "orders",
            entity_id: targetOrder.id,
            created_at: nowIso,
            read_at: null,
          }));

          return {
            ...prev,
            certificates: nextCerts,
            documents: nextDocs,
            orders: prev.orders.map((o) =>
              o.id === targetOrder.id
                ? {
                  ...o,
                  status: nextStatus,
                  po_status:
                    nextStatus !== "DITERIMA" ? ("PO_TERVERIFIKASI" as PoStatus) : o.po_status,
                  po_number:
                    o.po_number ??
                    (nextStatus !== "DITERIMA"
                      ? `PO/BKI/${todayWib.slice(0, 4)}/${o.id.slice(-4).toUpperCase()}`
                      : null),
                  po_date: o.po_date ?? (nextStatus !== "DITERIMA" ? todayWib : null),
                  resulting_certificate_id: resultingCertId,
                  completed_at: nextStatus === "SELESAI" ? nowIso : o.completed_at,
                  updated_at: nowIso,
                  version: o.version + 1,
                }
                : o
            ),
            orderHistory: [
              ...prev.orderHistory,
              {
                id: maxHistId + 1,
                order_id: targetOrder.id,
                from_status: targetOrder.status,
                to_status: nextStatus,
                note: histNote,
                visible_in_portal: true,
                changed_at: nowIso,
              },
            ],
            notifications: [...newNotifs, ...prev.notifications],
          };
        },
        {
          flashed: [targetOrder.id],
          toastTitle: `Order ${targetOrder.number} → ${nextStatus}`,
          toastDesc:
            nextStatus === "SELESAI"
              ? "Sertifikat baru telah terbit di My Sertifikat!"
              : "Riwayat status order diperbarui realtime.",
        }
      );

      notifyToast({
        title: `Order ${targetOrder.number} → ${nextStatus}`,
        description:
          nextStatus === "SELESAI"
            ? "Sertifikat baru otomatis tersedia di My Sertifikat & sertifikat asal berstatus Diperpanjang."
            : "Perubahan status order diterima secara realtime.",
        tone: nextStatus === "SELESAI" ? "success" : "info",
      });
    },
    [company?.city, currentUser, notifyToast, orders, persistSnapshot, todayWib]
  );

  const bridgeAccounts = useMemo(() => {
    if (!isBridgeMode || !db) return [];
    const compMap = new Map(db.companies.map((c) => [c.id, c]));
    return db.users
      .filter((u) => u.status === "aktif")
      .map((u) => {
        const comp = compMap.get(u.company_id);
        const roleLabel =
          u.role === "company_admin"
            ? "Admin"
            : u.role === "company_viewer"
              ? "Viewer"
              : "Staf";
        const tierLabel =
          u.parent_company_id || comp?.parent_company_id ? "Anak" : "Induk";
        return {
          email: u.email,
          password: db.passwords[u.email.toLowerCase()] ?? "bki12345",
          label: `${roleLabel} (${tierLabel}) · ${comp?.name ?? u.full_name}`,
        };
      });
  }, [db, isBridgeMode]);

  const value = useMemo<PortalContextValue>(
    () => ({
      ready,
      isSupabaseMode,
      isBridgeMode,
      bridgeAccounts,
      runtimeConfig,
      announcementBanner: runtimeConfig?.announcementBanner ?? "",
      maintenanceMode: runtimeConfig?.maintenanceMode ?? false,
      reloadRuntimeConfig,
      todayWib,
      nowMs,
      currentUser,
      company,
      parentCompany,
      subsidiaries,
      accessibleCompanies,
      isParentCompany,
      canManageSubsidiaries,
      selectedCompanyId,
      setSelectedCompanyId,
      getCompanyName,
      getCompanyCertSummary,
      companyUsers,
      certificateTypes,
      certificates,
      documents,
      reminders,
      submissions,
      orders,
      orderHistory,
      notifications,
      unreadNotifCount,
      changeRequests,
      securityLogs,
      connectionState,
      flashedIds,
      pendingExternalUpdate,
      applyPendingExternalUpdate,
      setFormEditing,
      notifyToast,
      login,
      verifyMfaLogin,
      logout,
      acceptInvitation,
      getInvitationPreview,
      requestPasswordReset,
      completePasswordReset,
      changePassword,
      toggleMfa,
      getCertificateType,
      canRequestRenewal,
      createSignedDocumentUrl,
      createSubsidiaryCompany,
      updatePicContactWithOtp,
      proposeCompanyLegalChange,
      updateReminderPreferences,
      inviteCompanyUser,
      updateCompanyUserRole,
      toggleCompanyUserStatus,
      saveSubmissionDraft,
      uploadSubmissionDocument,
      removeSubmissionDocument,
      submitSubmission,
      submitOrderPo,
      markNotificationRead,
      markAllNotificationsRead,
      refreshData,
      simulateStaffUpdateValidity,
      simulateIncomingReminderH30,
      simulateAdvanceActiveOrder,
    }),
    [
      ready,
      isSupabaseMode,
      isBridgeMode,
      bridgeAccounts,
      runtimeConfig,
      reloadRuntimeConfig,
      todayWib,
      nowMs,
      currentUser,
      company,
      parentCompany,
      subsidiaries,
      accessibleCompanies,
      isParentCompany,
      canManageSubsidiaries,
      selectedCompanyId,
      setSelectedCompanyId,
      getCompanyName,
      getCompanyCertSummary,
      companyUsers,
      certificateTypes,
      certificates,
      documents,
      reminders,
      submissions,
      orders,
      orderHistory,
      notifications,
      unreadNotifCount,
      changeRequests,
      securityLogs,
      connectionState,
      flashedIds,
      pendingExternalUpdate,
      applyPendingExternalUpdate,
      setFormEditing,
      notifyToast,
      login,
      verifyMfaLogin,
      logout,
      acceptInvitation,
      getInvitationPreview,
      requestPasswordReset,
      completePasswordReset,
      changePassword,
      toggleMfa,
      getCertificateType,
      canRequestRenewal,
      createSignedDocumentUrl,
      createSubsidiaryCompany,
      updatePicContactWithOtp,
      proposeCompanyLegalChange,
      updateReminderPreferences,
      inviteCompanyUser,
      updateCompanyUserRole,
      toggleCompanyUserStatus,
      saveSubmissionDraft,
      uploadSubmissionDocument,
      removeSubmissionDocument,
      submitSubmission,
      submitOrderPo,
      markNotificationRead,
      markAllNotificationsRead,
      refreshData,
      simulateStaffUpdateValidity,
      simulateIncomingReminderH30,
      simulateAdvanceActiveOrder,
    ]
  );

  return (
    <PortalContext.Provider value={value}>
      <Suspense fallback={null}>
        <BridgePresencePathWatcher
          enabled={Boolean(isBridgeMode && ready)}
          user={currentUser}
          onPathChange={handlePresencePathChange}
        />
      </Suspense>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </PortalContext.Provider>
  );
}

export function usePortal(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) {
    throw new Error("usePortal harus dipanggil di dalam <PortalProvider>.");
  }
  return ctx;
}

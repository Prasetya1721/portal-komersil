"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  LogOut,
  Pencil,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Settings2,
  ShieldCheck,
  Terminal,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  Wrench,
  XCircle,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { usePortal } from "@/lib/portal-context";
import { buildInitialSeedSnapshot, type LocalDatabaseSnapshot } from "@/lib/seed-data";
import { createDevRealtimeClient } from "@/lib/supabase/client";
import { cn, formatDateTimeWib, getTodayWibDateString } from "@/lib/utils";

type DevTab = "database" | "accounts" | "web" | "inspect";

interface ManagedPortalUser {
  id: string;
  company_id: string;
  parent_company_id?: string | null;
  access_scope?: "induk_dan_anak" | "perusahaan_saja";
  full_name: string;
  email: string;
  phone: string | null;
  role: "company_admin" | "company_staff" | "company_viewer";
  status: "aktif" | "nonaktif" | "diundang";
  mfa_enabled?: boolean;
  last_login_at?: string | null;
}

interface ManagedCompanyOption {
  id: string;
  code: string | null;
  name: string;
  parent_company_id?: string | null;
  status: string;
}

interface DevConfigResponse {
  config: {
    dataSourceMode: "auto" | "bridge" | "supabase" | "local";
    databaseApiUrl: string;
    hasSyncSecret: boolean;
    syncSecretPreview: string;
    supabaseUrl: string;
    supabaseAnonKey: string;
    hasServiceRoleKey: boolean;
    serviceRoleKeyPreview: string;
    realtimeEnabled: boolean;
    realtimePollIntervalSec: number;
    maintenanceMode: boolean;
    maintenanceMessage: string;
    announcementBanner: string;
    idleTimeoutMinutes: number;
    devUsername?: string;
    devStealthPath?: string;
    hasCustomDevKey?: boolean;
    updatedAt: string | null;
    updatedBy: string | null;
  };
  runtimeSummary: {
    effectiveSource: "bridge" | "supabase" | "local";
    hasValidBridge: boolean;
    databaseApiUrl: string;
    hasValidSupabase: boolean;
  };
  environment: {
    isVercel?: boolean;
    hasEnvLocal: boolean;
    hasEnvDatabaseApiUrl: boolean;
    hasEnvSyncSecret: boolean;
    hasEnvSupabaseUrl: boolean;
    hasEnvSupabaseAnonKey: boolean;
    hasEnvServiceRoleKey: boolean;
    portalGateEnabled: boolean;
    usingCustomDevEnv: boolean;
    canRotateDevUser?: boolean;
    canRotateDevPassword: boolean;
    canRotateDevKey?: boolean;
    canRotateDevStealthPath?: boolean;
    appUrl: string;
    timezone: string;
  };
}

interface BridgeCheckResponse {
  ok: boolean;
  checkedAt: string;
  databaseApiUrl: string;
  snapshotCheck: {
    ok: boolean;
    status: number;
    latencyMs: number;
    counts?: Record<string, number>;
    error?: string;
  };
  webhookCheck: { ok: boolean; status: number; latencyMs: number; error?: string };
  sseCheck: { ok: boolean; status: number; latencyMs: number; error?: string };
}

interface DbCheckResult {
  ok: boolean;
  checkedAt: string;
  latencyMs: number;
  usingServiceRole: boolean;
  authHealth: { ok: boolean; status: number; detail?: string };
  summary: { totalTables: number; reachableTables: number };
  tables: Array<{
    table: string;
    ok: boolean;
    count: number | null;
    error: string | null;
    code: string | null;
  }>;
}

interface DbInspectResult {
  usingServiceRole: boolean;
  fetchedAt: string;
  companies: { rows: Array<Record<string, unknown>>; error: string | null };
  portalUsers: { rows: Array<Record<string, unknown>>; error: string | null };
  appSettings: { rows: Array<Record<string, unknown>>; error: string | null };
  auditLogs: { rows: Array<Record<string, unknown>>; error: string | null };
  breakdowns: {
    certificates: Record<string, number> | null;
    submissions: Record<string, number> | null;
    orders: Record<string, number> | null;
  };
}

interface RealtimeEventLog {
  id: string;
  at: string;
  table: string;
  eventType: string;
  summary: string;
}

const MONITORED_REALTIME_TABLES = [
  "certificates",
  "certificate_documents",
  "submissions",
  "orders",
  "order_status_history",
  "notifications",
  "reminders",
  "companies",
  "portal_users",
  "company_change_requests",
  "app_settings",
] as const;

export default function DevConsolePage() {
  const router = useRouter();
  const { reloadRuntimeConfig, notifyToast } = usePortal();

  const [loading, setLoading] = useState(true);
  const [devUsername, setDevUsername] = useState<string>("");
  const [activeTab, setActiveTab] = useState<DevTab>("database");
  const [data, setData] = useState<DevConfigResponse | null>(null);

  // Form Koneksi Database & Bridge
  const [dataSourceMode, setDataSourceMode] = useState<"auto" | "bridge" | "supabase" | "local">(
    "auto"
  );
  const [databaseApiUrl, setDatabaseApiUrl] = useState("https://database-bki.vercel.app");
  const [syncSecretInput, setSyncSecretInput] = useState("");
  const [clearSyncSecret, setClearSyncSecret] = useState(false);
  const [showSyncSecret, setShowSyncSecret] = useState(false);
  const [testingBridge, setTestingBridge] = useState(false);
  const [bridgeCheckResult, setBridgeCheckResult] = useState<BridgeCheckResponse | null>(null);
  const [supabaseUrl, setSupabaseUrl] = useState("");
  const [supabaseAnonKey, setSupabaseAnonKey] = useState("");
  const [supabaseServiceRoleKey, setSupabaseServiceRoleKey] = useState("");
  const [clearServiceRoleKey, setClearServiceRoleKey] = useState(false);
  const [showAnonKey, setShowAnonKey] = useState(false);
  const [showServiceKey, setShowServiceKey] = useState(false);
  const [syncEnvLocal, setSyncEnvLocal] = useState(false);

  // Form Pemeliharaan & Web
  const [realtimeEnabled, setRealtimeEnabled] = useState(true);
  const [realtimePollIntervalSec, setRealtimePollIntervalSec] = useState(30);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState("");
  const [announcementBanner, setAnnouncementBanner] = useState("");
  const [idleTimeoutMinutes, setIdleTimeoutMinutes] = useState(30);

  // Rotasi akun & kredensial dev
  const [newDevUsername, setNewDevUsername] = useState("");
  const [newDevStealthPath, setNewDevStealthPath] = useState("");
  const [newDevPassword, setNewDevPassword] = useState("");
  const [confirmDevPassword, setConfirmDevPassword] = useState("");
  const [newDevAccessKey, setNewDevAccessKey] = useState("");
  const [showNewDevPwd, setShowNewDevPwd] = useState(false);
  const [showNewDevKey, setShowNewDevKey] = useState(false);
  const [pwdMessage, setPwdMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  // Manajemen Akun Portal Customer (portal_users)
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountsWritable, setAccountsWritable] = useState(false);
  const [accountsSource, setAccountsSource] = useState<string>("none");
  const [portalAccounts, setPortalAccounts] = useState<ManagedPortalUser[]>([]);
  const [companyOptions, setCompanyOptions] = useState<ManagedCompanyOption[]>([]);
  const [accountSearch, setAccountSearch] = useState("");
  const [accountModalMode, setAccountModalMode] = useState<"create" | "edit" | null>(null);
  const [accountForm, setAccountForm] = useState({
    id: "",
    full_name: "",
    email: "",
    phone: "",
    company_id: "",
    role: "company_staff" as "company_admin" | "company_staff" | "company_viewer",
    status: "aktif" as "aktif" | "nonaktif" | "diundang",
    access_scope: "induk_dan_anak" as "induk_dan_anak" | "perusahaan_saja",
    password: "",
    reset_mfa: false,
  });
  const [accountError, setAccountError] = useState("");
  const [accountSaving, setAccountSaving] = useState(false);

  const [savingConfig, setSavingConfig] = useState(false);
  const [testingDb, setTestingDb] = useState(false);
  const [dbCheckResult, setDbCheckResult] = useState<DbCheckResult | null>(null);

  // Monitor Realtime Live
  const [rtStatus, setRtStatus] = useState<"disconnected" | "connecting" | "live" | "error">(
    "disconnected"
  );
  const [rtEvents, setRtEvents] = useState<RealtimeEventLog[]>([]);
  const rtChannelRef = useRef<RealtimeChannel | null>(null);
  const rtSseRef = useRef<EventSource | null>(null);

  // Inspeksi Database
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectResult, setInspectResult] = useState<DbInspectResult | null>(null);
  const [inspectError, setInspectError] = useState("");
  const [settingKey, setSettingKey] = useState("");
  const [settingJson, setSettingJson] = useState('""');
  const [savingSetting, setSavingSetting] = useState(false);

  // Snapshot Lokal
  const [localSnapshotStats, setLocalSnapshotStats] = useState<{
    companies: number;
    users: number;
    certificates: number;
    documents: number;
    submissions: number;
    orders: number;
  } | null>(null);

  const refreshLocalSnapshotStats = useCallback(() => {
    try {
      const raw = localStorage.getItem("certtrack_portal_db_v4");
      if (!raw) {
        setLocalSnapshotStats(null);
        return;
      }
      const parsed = JSON.parse(raw) as LocalDatabaseSnapshot;
      setLocalSnapshotStats({
        companies: parsed.companies?.length ?? 0,
        users: parsed.users?.length ?? 0,
        certificates: parsed.certificates?.length ?? 0,
        documents: parsed.documents?.length ?? 0,
        submissions: parsed.submissions?.length ?? 0,
        orders: parsed.orders?.length ?? 0,
      });
    } catch {
      setLocalSnapshotStats(null);
    }
  }, []);

  const fetchDevConfig = useCallback(async () => {
    try {
      const [authRes, cfgRes] = await Promise.all([
        fetch("/api/dev/auth", { cache: "no-store" }),
        fetch("/api/dev/config", { cache: "no-store" }),
      ]);

      if (cfgRes.status === 401) {
        router.replace("/dev/login");
        return;
      }

      const authJson = await authRes.json().catch(() => null);
      if (!authJson?.authenticated) {
        router.replace("/dev/login");
        return;
      }
      setDevUsername(authJson.username ?? "dev");

      const cfgJson = (await cfgRes.json()) as DevConfigResponse;
      setData(cfgJson);
      setDataSourceMode(cfgJson.config.dataSourceMode);
      setDatabaseApiUrl(cfgJson.config.databaseApiUrl || "https://database-bki.vercel.app");
      setSupabaseUrl(cfgJson.config.supabaseUrl);
      setSupabaseAnonKey(cfgJson.config.supabaseAnonKey);
      setRealtimeEnabled(cfgJson.config.realtimeEnabled);
      setRealtimePollIntervalSec(cfgJson.config.realtimePollIntervalSec);
      setMaintenanceMode(cfgJson.config.maintenanceMode);
      setMaintenanceMessage(cfgJson.config.maintenanceMessage);
      setAnnouncementBanner(cfgJson.config.announcementBanner);
      setIdleTimeoutMinutes(cfgJson.config.idleTimeoutMinutes);
      setNewDevUsername(cfgJson.config.devUsername || authJson.username || "");
      setNewDevStealthPath(cfgJson.config.devStealthPath || "/ops-bki-sys-7q9x");
    } catch {
      notifyToast({
        title: "Gagal memuat konfigurasi dev",
        tone: "danger",
      });
    } finally {
      setLoading(false);
    }
  }, [notifyToast, router]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      void fetchDevConfig();
      refreshLocalSnapshotStats();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchDevConfig, refreshLocalSnapshotStats]);

  const disconnectRealtimeMonitor = useCallback(() => {
    if (rtChannelRef.current) {
      void rtChannelRef.current.unsubscribe();
      rtChannelRef.current = null;
    }
    if (rtSseRef.current) {
      rtSseRef.current.close();
      rtSseRef.current = null;
    }
    setRtStatus("disconnected");
  }, []);

  useEffect(() => {
    return () => {
      disconnectRealtimeMonitor();
    };
  }, [disconnectRealtimeMonitor]);

  function connectBridgeSseMonitor() {
    disconnectRealtimeMonitor();
    setRtStatus("connecting");
    const es = new EventSource("/api/sync/events");
    es.onopen = () => setRtStatus("live");
    es.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as {
          entity?: string;
          action?: string;
          entity_id?: string | null;
          entityId?: string | null;
          summary?: string | null;
          at?: string;
        };
        setRtStatus(payload.action === "ERROR" ? "error" : "live");
        const entry: RealtimeEventLog = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          at: payload.at || new Date().toISOString(),
          table: `bridge:${payload.entity ?? "system"}`,
          eventType: payload.action ?? "SYNC",
          summary: payload.summary || `id=${String(payload.entity_id ?? payload.entityId ?? "-")}`,
        };
        setRtEvents((prev) => [entry, ...prev].slice(0, 60));
      } catch {
        // ignore
      }
    };
    es.onerror = () => setRtStatus("error");
    rtSseRef.current = es;
  }

  function connectRealtimeMonitor() {
    disconnectRealtimeMonitor();
    const client = createDevRealtimeClient(supabaseUrl, supabaseAnonKey);
    if (!client) {
      notifyToast({
        title: "URL & Anon Key Supabase belum valid",
        description: "Isi Supabase URL dan Anon Key terlebih dahulu untuk menyambung realtime.",
        tone: "warning",
      });
      return;
    }

    setRtStatus("connecting");
    const channel = client.channel(`dev-monitor-${Date.now()}`);

    for (const tableName of MONITORED_REALTIME_TABLES) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: tableName },
        (payload) => {
          const rec = (payload.new || payload.old || {}) as Record<string, unknown>;
          const idVal = rec.id ?? rec.key ?? "-";
          const extra =
            rec.certificate_number ??
            rec.number ??
            rec.name ??
            rec.title ??
            rec.status ??
            "";
          const entry: RealtimeEventLog = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            at: new Date().toISOString(),
            table: tableName,
            eventType: payload.eventType,
            summary: `id=${String(idVal)}${extra ? ` · ${String(extra)}` : ""}`,
          };
          setRtEvents((prev) => [entry, ...prev].slice(0, 60));
        }
      );
    }

    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        setRtStatus("live");
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        setRtStatus("error");
      } else if (status === "CLOSED") {
        setRtStatus("disconnected");
      }
    });

    rtChannelRef.current = channel;
  }

  async function handleSaveConfig(options?: { includePassword?: boolean }) {
    setSavingConfig(true);
    setPwdMessage(null);
    try {
      const payload: Record<string, unknown> = {
        dataSourceMode,
        databaseApiUrl,
        clearSyncSecret,
        supabaseUrl,
        supabaseAnonKey,
        clearServiceRoleKey,
        syncEnvLocal,
        realtimeEnabled,
        realtimePollIntervalSec: Number(realtimePollIntervalSec),
        maintenanceMode,
        maintenanceMessage,
        announcementBanner,
        idleTimeoutMinutes: Number(idleTimeoutMinutes),
      };
      if (syncSecretInput.trim()) {
        payload.syncSecret = syncSecretInput.trim();
      }
      if (supabaseServiceRoleKey.trim()) {
        payload.supabaseServiceRoleKey = supabaseServiceRoleKey.trim();
      }
      if (options?.includePassword) {
        if (newDevUsername.trim()) {
          payload.newDevUsername = newDevUsername.trim().toLowerCase();
        }
        if (newDevStealthPath.trim()) {
          payload.newDevStealthPath = newDevStealthPath.trim();
        }
        if (newDevPassword.length > 0) {
          if (newDevPassword.length < 8) {
            setPwdMessage({ tone: "err", text: "Kata sandi dev baru minimal 8 karakter." });
            setSavingConfig(false);
            return;
          }
          if (newDevPassword !== confirmDevPassword) {
            setPwdMessage({ tone: "err", text: "Konfirmasi kata sandi tidak cocok." });
            setSavingConfig(false);
            return;
          }
          payload.newDevPassword = newDevPassword;
        }
        if (newDevAccessKey.trim()) {
          if (newDevAccessKey.trim().length < 4) {
            setPwdMessage({ tone: "err", text: "Kunci akses dev baru minimal 4 karakter." });
            setSavingConfig(false);
            return;
          }
          payload.newDevAccessKey = newDevAccessKey.trim();
        }
      }

      const res = await fetch("/api/dev/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        notifyToast({
          title: "Gagal menyimpan konfigurasi",
          description: json?.error ?? "Periksa kembali isian Anda.",
          tone: "danger",
        });
        setSavingConfig(false);
        return;
      }

      setData(json as DevConfigResponse);
      setSyncSecretInput("");
      setClearSyncSecret(false);
      setSupabaseServiceRoleKey("");
      setClearServiceRoleKey(false);
      if (options?.includePassword) {
        setNewDevPassword("");
        setConfirmDevPassword("");
        setNewDevAccessKey("");
        setDevUsername((json as DevConfigResponse).config.devUsername || devUsername);
        setPwdMessage({
          tone: "ok",
          text: "Kredensial / jalur akses akun developer berhasil diperbarui.",
        });
      }

      await reloadRuntimeConfig();

      notifyToast({
        title: "Konfigurasi web & database diterapkan",
        description:
          json?.envSyncResult && !json.envSyncResult.ok
            ? `Tersimpan di runtime, namun .env.local gagal ditulis: ${json.envSyncResult.error}`
            : `Sumber aktif: ${
                json?.runtimeSummary?.effectiveSource === "bridge"
                  ? "Web Database Bridge"
                  : json?.runtimeSummary?.effectiveSource === "supabase"
                    ? "Supabase Live"
                    : "Lokal Interaktif"
              }`,
        tone: "success",
      });
    } catch {
      notifyToast({ title: "Kendala jaringan saat menyimpan konfigurasi", tone: "danger" });
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleTestBridgeConnection() {
    setTestingBridge(true);
    try {
      const res = await fetch("/api/dev/bridge-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          databaseApiUrl,
          syncSecret: syncSecretInput.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        notifyToast({
          title: "Uji koneksi Web Database Bridge gagal",
          description: json?.error ?? "Periksa URL Web Database & BKI_SYNC_SECRET.",
          tone: "danger",
        });
        setTestingBridge(false);
        return;
      }
      setBridgeCheckResult(json as BridgeCheckResponse);
      notifyToast({
        title: json.ok ? "Bridge Web Database Terhubung" : "Bridge perlu perhatian",
        description: json.ok
          ? `Snapshot (${json.snapshotCheck.latencyMs} ms), Webhook (${json.webhookCheck.latencyMs} ms), SSE (${json.sseCheck.latencyMs} ms)`
          : json.snapshotCheck?.error || json.webhookCheck?.error || "Periksa detail hasil uji.",
        tone: json.ok ? "success" : "warning",
      });
    } catch {
      notifyToast({ title: "Gagal menghubungi endpoint uji Bridge", tone: "danger" });
    } finally {
      setTestingBridge(false);
    }
  }

  async function handleTestDbConnection() {
    setTestingDb(true);
    try {
      const res = await fetch("/api/dev/db-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supabaseUrl,
          supabaseAnonKey,
          supabaseServiceRoleKey: supabaseServiceRoleKey.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        notifyToast({
          title: "Uji koneksi database gagal",
          description: json?.error ?? "Pastikan URL dan Key Supabase benar.",
          tone: "danger",
        });
        setTestingDb(false);
        return;
      }
      setDbCheckResult(json as DbCheckResult);
      notifyToast({
        title: `Uji Koneksi Selesai (${json.latencyMs} ms)`,
        description: `${json.summary.reachableTables}/${json.summary.totalTables} tabel dapat dijangkau.`,
        tone: json.summary.reachableTables > 0 ? "success" : "warning",
      });
    } catch {
      notifyToast({ title: "Gagal menghubungi server untuk uji koneksi", tone: "danger" });
    } finally {
      setTestingDb(false);
    }
  }

  async function handleInspectDatabase() {
    setInspectLoading(true);
    setInspectError("");
    try {
      const res = await fetch("/api/dev/db-inspect", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setInspectError(json?.error ?? "Gagal memuat inspeksi database.");
        setInspectLoading(false);
        return;
      }
      setInspectResult(json as DbInspectResult);
    } catch {
      setInspectError("Terjadi kendala jaringan saat memeriksa database.");
    } finally {
      setInspectLoading(false);
    }
  }

  async function handleUpsertSetting(e: React.FormEvent) {
    e.preventDefault();
    setSavingSetting(true);
    try {
      const res = await fetch("/api/dev/db-inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_setting",
          key: settingKey,
          rawJson: settingJson,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        notifyToast({
          title: "Gagal memperbarui app_settings",
          description: json?.error ?? "Pastikan Service Role Key aktif dan nilai JSON valid.",
          tone: "danger",
        });
      } else {
        notifyToast({ title: `app_settings["${settingKey}"] disimpan`, tone: "success" });
        setSettingKey("");
        setSettingJson('""');
        await handleInspectDatabase();
      }
    } finally {
      setSavingSetting(false);
    }
  }

  async function fetchPortalAccounts() {
    setAccountsLoading(true);
    try {
      const res = await fetch("/api/dev/accounts", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        ok?: boolean;
        writable?: boolean;
        source?: string;
        accounts?: ManagedPortalUser[];
        companies?: ManagedCompanyOption[];
      };
      setAccountsWritable(Boolean(json.writable));
      setAccountsSource(json.source ?? "none");
      setPortalAccounts(json.accounts ?? []);
      setCompanyOptions(json.companies ?? []);
    } finally {
      setAccountsLoading(false);
    }
  }

  function openCreateAccountModal() {
    setAccountError("");
    setAccountForm({
      id: "",
      full_name: "",
      email: "",
      phone: "",
      company_id: companyOptions[0]?.id ?? "",
      role: "company_staff",
      status: "aktif",
      access_scope: "induk_dan_anak",
      password: "",
      reset_mfa: false,
    });
    setAccountModalMode("create");
  }

  function openEditAccountModal(acc: ManagedPortalUser) {
    setAccountError("");
    setAccountForm({
      id: acc.id,
      full_name: acc.full_name,
      email: acc.email,
      phone: acc.phone ?? "",
      company_id: acc.company_id,
      role: acc.role,
      status: acc.status,
      access_scope: acc.access_scope ?? "induk_dan_anak",
      password: "",
      reset_mfa: false,
    });
    setAccountModalMode("edit");
  }

  async function handleSavePortalAccount(e: React.FormEvent) {
    e.preventDefault();
    setAccountError("");
    setAccountSaving(true);
    try {
      const isCreate = accountModalMode === "create";
      const res = await fetch("/api/dev/accounts", {
        method: isCreate ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isCreate
            ? {
                full_name: accountForm.full_name,
                email: accountForm.email,
                phone: accountForm.phone,
                company_id: accountForm.company_id,
                role: accountForm.role,
                access_scope: accountForm.access_scope,
                password: accountForm.password,
              }
            : {
                id: accountForm.id,
                full_name: accountForm.full_name,
                email: accountForm.email,
                phone: accountForm.phone,
                role: accountForm.role,
                status: accountForm.status,
                access_scope: accountForm.access_scope,
                new_password: accountForm.password || undefined,
                reset_mfa: accountForm.reset_mfa,
              }
        ),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setAccountError(json?.error ?? "Gagal menyimpan akun portal.");
        return;
      }
      setAccountModalMode(null);
      await fetchPortalAccounts();
      notifyToast({
        title: isCreate ? "Akun portal baru ditambahkan" : "Akun portal berhasil diperbarui",
        description: accountForm.email,
        tone: "success",
      });
    } finally {
      setAccountSaving(false);
    }
  }

  async function handleDeletePortalAccount(acc: ManagedPortalUser) {
    const res = await fetch(`/api/dev/accounts?id=${encodeURIComponent(acc.id)}`, {
      method: "DELETE",
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      notifyToast({
        title: "Gagal menghapus akun",
        description: json?.error ?? "Terjadi kesalahan.",
        tone: "danger",
      });
      return;
    }
    await fetchPortalAccounts();
    notifyToast({
      title: `Akun ${acc.email} dihapus`,
      tone: "info",
    });
  }

  async function handleDevLogout() {
    disconnectRealtimeMonitor();
    await fetch("/api/dev/auth", { method: "DELETE" }).catch(() => undefined);
    router.push("/login");
    router.refresh();
  }

  function handleExportLocalSnapshot() {
    try {
      const raw = localStorage.getItem("certtrack_portal_db_v4");
      if (!raw) {
        notifyToast({ title: "Snapshot lokal belum tersedia di browser ini", tone: "warning" });
        return;
      }
      const blob = new Blob([raw], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `certtrack-snapshot-${getTodayWibDateString(Date.now())}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      notifyToast({ title: "Gagal mengekspor snapshot", tone: "danger" });
    }
  }

  async function handleResetLocalSnapshot() {
    const todayWib = getTodayWibDateString(Date.now());
    const fresh = buildInitialSeedSnapshot(todayWib);
    localStorage.setItem("certtrack_portal_db_v4", JSON.stringify(fresh));
    localStorage.removeItem("certtrack_portal_db_v1");
    localStorage.removeItem("certtrack_portal_db_v2");
    localStorage.removeItem("certtrack_portal_db_v3");
    localStorage.removeItem("certtrack_portal_uid_v1");
    refreshLocalSnapshotStats();
    await reloadRuntimeConfig();
    notifyToast({
      title: "Cache snapshot lokal dikosongkan",
      description: "Seluruh data cache lokal di browser ini telah dibersihkan (tanpa data dummy).",
      tone: "info",
    });
  }

  function handleClearLocalLockout() {
    localStorage.removeItem("certtrack_portal_lockout_v1");
    notifyToast({
      title: "Kunci percobaan login lokal dibersihkan",
      tone: "success",
    });
  }

  if (loading || !data) {
    return (
      <div className="min-h-dvh bg-slate-50">
        <div className="h-14 bg-slate-900" />
        <div className="mx-auto max-w-[1200px] px-4 py-10 text-sm text-gray-500">
          Memuat Konsol Developer…
        </div>
      </div>
    );
  }

  const effectiveSource = data.runtimeSummary.effectiveSource;
  const effectiveSupabase = effectiveSource === "supabase";
  const effectiveBridge = effectiveSource === "bridge";
  const webhookReceiverUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/sync/webhook`
      : "http://localhost:3000/api/sync/webhook";

  return (
    <div className="min-h-dvh bg-[var(--bg-page)]">
      {/* Header Developer */}
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Logo variant="white" size="sm" />
            <div className="hidden sm:block h-5 w-px bg-white/15" />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-0.5 text-xs font-medium text-sky-200">
              <Terminal size={13} />
              <span>Dev Console · Maintenance &amp; DB Realtime</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs text-slate-200">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  effectiveSupabase || effectiveBridge ? "bg-emerald-400" : "bg-amber-400"
                )}
              />
              <span>
                {effectiveBridge
                  ? "Mode: Web DB Bridge"
                  : effectiveSupabase
                    ? "Mode: Supabase Live"
                    : "Mode: Lokal Interaktif"}
              </span>
            </span>

            <span className="hidden sm:inline-block text-xs text-slate-300 px-2">
              {devUsername}
            </span>

            <Link
              href="/dashboard"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-md)] border border-white/20 px-3 text-xs font-medium text-white hover:bg-white/10"
            >
              <span>Buka Portal</span>
              <ExternalLink size={13} />
            </Link>

            <Button
              variant="secondary"
              size="sm"
              leftIcon={<LogOut size={14} />}
              onClick={() => void handleDevLogout()}
            >
              Keluar Dev
            </Button>
          </div>
        </div>

        {/* Sub-navigasi Tab */}
        <div className="border-t border-slate-800 bg-slate-950/60">
          <div className="mx-auto flex max-w-[1200px] gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8">
            {[
              { id: "database" as const, label: "Koneksi Database & Realtime", Icon: Database },
              { id: "accounts" as const, label: "Edit Akun & Akses", Icon: Users },
              { id: "web" as const, label: "Pemeliharaan & Pengaturan Web", Icon: Wrench },
              { id: "inspect" as const, label: "Inspeksi Database & Snapshot", Icon: Activity },
            ].map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    if (id === "accounts" && portalAccounts.length === 0 && !accountsLoading) {
                      void fetchPortalAccounts();
                    }
                  }}
                  className={cn(
                    "inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer transition-colors",
                    active
                      ? "border-sky-400 text-white bg-white/5"
                      : "border-transparent text-slate-400 hover:text-white"
                  )}
                >
                  <Icon size={15} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Ringkasan Status */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardBody className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-gray-500">Sumber Data Aktif</p>
                <p className="mt-1 text-base font-semibold text-gray-900">
                  {effectiveBridge
                    ? "Web DB Bridge"
                    : effectiveSupabase
                      ? "Supabase Portal DB"
                      : "Lokal Browser"}
                </p>
                <p className="mt-0.5 text-[11px] text-gray-500">
                  Kebijakan: {dataSourceMode.toUpperCase()}
                </p>
              </div>
              <Database
                size={20}
                className={effectiveSupabase ? "text-emerald-600" : "text-amber-600"}
              />
            </CardBody>
          </Card>

          <Card>
            <CardBody className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-gray-500">Monitor WebSocket Realtime</p>
                <p className="mt-1 text-base font-semibold text-gray-900">
                  {rtStatus === "live"
                    ? "Terhubung Live"
                    : rtStatus === "connecting"
                      ? "Menyambungkan…"
                      : rtStatus === "error"
                        ? "Kendala Kanal"
                        : "Belum Disambung"}
                </p>
                <p className="mt-0.5 text-[11px] text-gray-500">
                  {rtEvents.length} event tercatat
                </p>
              </div>
              <Radio
                size={20}
                className={rtStatus === "live" ? "text-emerald-600" : "text-gray-400"}
              />
            </CardBody>
          </Card>

          <Card>
            <CardBody className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-gray-500">Status Pemeliharaan Web</p>
                <p className="mt-1 text-base font-semibold text-gray-900">
                  {data.config.maintenanceMode ? "Mode Pemeliharaan ON" : "Operasional Normal"}
                </p>
                <p className="mt-0.5 text-[11px] text-gray-500">
                  Sesi dev tetap dapat mengakses web
                </p>
              </div>
              <Wrench
                size={20}
                className={data.config.maintenanceMode ? "text-amber-600" : "text-emerald-600"}
              />
            </CardBody>
          </Card>

          <Card>
            <CardBody className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-gray-500">Kredensial Dev Terisolasi</p>
                <p className="mt-1 text-base font-semibold text-gray-900 truncate max-w-[170px]">
                  {devUsername}
                </p>
                <p className="mt-0.5 text-[11px] text-gray-500">
                  Terpisah dari akun demo customer
                </p>
              </div>
              <ShieldCheck size={20} className="text-[var(--primary)]" />
            </CardBody>
          </Card>
        </div>

        {/* TAB 1: KONEKSI DATABASE & REALTIME */}
        {activeTab === "database" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <Card>
                <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-gray-900">
                      Konfigurasi Koneksi Portal Database (Supabase)
                    </h2>
                    <p className="text-xs text-gray-500">
                      Hubungkan portal ke database Supabase bersama (CertTrack Internal &amp; Portal)
                      secara langsung tanpa memodifikasi akun demo.
                    </p>
                  </div>
                </CardHeader>
                <CardBody className="space-y-4">
                  <Select
                    label="Mode Sumber Data Portal"
                    value={dataSourceMode}
                    onChange={(e) =>
                      setDataSourceMode(
                        e.target.value as "auto" | "bridge" | "supabase" | "local"
                      )
                    }
                    hint="Auto: Web DB Bridge (database-bki.vercel.app) → Supabase Terpadu → Lokal kosong."
                  >
                    <option value="auto">Otomatis (Bridge Web DB → Supabase Terpadu → Lokal)</option>
                    <option value="bridge">
                      Web Database Bridge (https://database-bki.vercel.app/)
                    </option>
                    <option value="supabase">Supabase Terpadu Langsung (PostgreSQL + Realtime)</option>
                    <option value="local">Kosong / Offline (Tanpa Data Dummy &amp; Backend)</option>
                  </Select>

                  {/* Bagian 1A: Koneksi ke Web Database (database-bki.vercel.app) */}
                  <div className="rounded-[var(--radius-md)] border border-sky-200 bg-sky-50/60 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Link2 size={16} className="text-[var(--primary)]" />
                        <span className="text-sm font-semibold text-gray-900">
                          Bridge Web Database (database-bki.vercel.app)
                        </span>
                      </div>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-gray-600 border border-sky-200">
                        SSE + Webhook + Snapshot
                      </span>
                    </div>

                    <Input
                      label="URL Web Database BKI"
                      type="url"
                      placeholder="https://database-bki.vercel.app"
                      value={databaseApiUrl}
                      onChange={(e) => setDatabaseApiUrl(e.target.value)}
                    />

                    <div className="space-y-1.5">
                      <Input
                        label="Shared Sync Secret (BKI_SYNC_SECRET)"
                        type={showSyncSecret ? "text" : "password"}
                        placeholder={
                          data.config.hasSyncSecret
                            ? `Tersimpan (${data.config.syncSecretPreview}) — isi untuk mengganti`
                            : "Tempel shared_sync_secret dari /dev database-bki.vercel.app"
                        }
                        value={syncSecretInput}
                        onChange={(e) => {
                          setSyncSecretInput(e.target.value);
                          setClearSyncSecret(false);
                        }}
                        rightSlot={
                          <button
                            type="button"
                            onClick={() => setShowSyncSecret((v) => !v)}
                            className="p-1.5 text-gray-500 hover:text-gray-800 cursor-pointer"
                          >
                            {showSyncSecret ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        }
                      />
                      {data.config.hasSyncSecret && !clearSyncSecret && (
                        <button
                          type="button"
                          onClick={() => setClearSyncSecret(true)}
                          className="text-xs font-medium text-[var(--danger)] hover:underline cursor-pointer"
                        >
                          Hapus Sync Secret tersimpan
                        </button>
                      )}
                    </div>

                    <div className="rounded-[var(--radius-sm)] border border-sky-200/80 bg-white p-2.5 text-[11px] text-gray-600">
                      <p className="font-medium text-gray-800">
                        Endpoint Webhook Portal (pasang di <code className="font-mono">/dev</code> Web Database jika deploy publik):
                      </p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <code className="font-mono text-[11px] text-[var(--primary)] truncate">
                          {webhookReceiverUrl}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(webhookReceiverUrl);
                            notifyToast({ title: "URL Webhook disalin", tone: "info" });
                          }}
                          className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 py-0.5 text-[11px] font-medium text-gray-700 hover:bg-gray-50 shrink-0 cursor-pointer"
                        >
                          <Copy size={11} />
                          <span>Salin</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={testingBridge}
                        loadingText="Menguji Bridge…"
                        leftIcon={<RefreshCw size={14} />}
                        onClick={() => void handleTestBridgeConnection()}
                      >
                        Uji Koneksi Bridge (Snapshot + Webhook + SSE)
                      </Button>
                    </div>

                    {bridgeCheckResult && (
                      <div className="rounded-[var(--radius-sm)] border border-sky-200 bg-white p-3 text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-gray-800">Snapshot API</span>
                          <span
                            className={
                              bridgeCheckResult.snapshotCheck.ok
                                ? "font-semibold text-emerald-700"
                                : "font-semibold text-red-600"
                            }
                          >
                            {bridgeCheckResult.snapshotCheck.ok
                              ? `OK (${bridgeCheckResult.snapshotCheck.latencyMs} ms)`
                              : bridgeCheckResult.snapshotCheck.error}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-gray-800">Webhook Ping (HMAC)</span>
                          <span
                            className={
                              bridgeCheckResult.webhookCheck.ok
                                ? "font-semibold text-emerald-700"
                                : "font-semibold text-red-600"
                            }
                          >
                            {bridgeCheckResult.webhookCheck.ok
                              ? `OK (${bridgeCheckResult.webhookCheck.latencyMs} ms)`
                              : bridgeCheckResult.webhookCheck.error}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-gray-800">Stream SSE Realtime</span>
                          <span
                            className={
                              bridgeCheckResult.sseCheck.ok
                                ? "font-semibold text-emerald-700"
                                : "font-semibold text-red-600"
                            }
                          >
                            {bridgeCheckResult.sseCheck.ok
                              ? `OK (${bridgeCheckResult.sseCheck.latencyMs} ms)`
                              : bridgeCheckResult.sseCheck.error}
                          </span>
                        </div>
                        {bridgeCheckResult.snapshotCheck.counts && (
                          <p className="pt-1 border-t border-gray-100 text-[11px] text-gray-600">
                            Data tersedia:{" "}
                            {bridgeCheckResult.snapshotCheck.counts.companies} perusahaan,{" "}
                            {bridgeCheckResult.snapshotCheck.counts.certificates} sertifikat,{" "}
                            {bridgeCheckResult.snapshotCheck.counts.submissions} submission,{" "}
                            {bridgeCheckResult.snapshotCheck.counts.orders} order.
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <Input
                    label="Supabase Project URL"
                    type="url"
                    placeholder="https://xyzcompany.supabase.co"
                    value={supabaseUrl}
                    onChange={(e) => setSupabaseUrl(e.target.value)}
                  />

                  <Input
                    label="Supabase Anon / Publishable Key"
                    type={showAnonKey ? "text" : "password"}
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                    value={supabaseAnonKey}
                    onChange={(e) => setSupabaseAnonKey(e.target.value)}
                    rightSlot={
                      <button
                        type="button"
                        onClick={() => setShowAnonKey((v) => !v)}
                        className="p-1.5 text-gray-500 hover:text-gray-800 cursor-pointer"
                      >
                        {showAnonKey ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    }
                  />

                  <div className="space-y-1.5">
                    <Input
                      label="Service Role Key (Opsional · Khusus Server & Inspeksi Dev)"
                      type={showServiceKey ? "text" : "password"}
                      placeholder={
                        data.config.hasServiceRoleKey
                          ? `Tersimpan di server (${data.config.serviceRoleKeyPreview}) — isi untuk mengganti`
                          : "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                      }
                      value={supabaseServiceRoleKey}
                      onChange={(e) => {
                        setSupabaseServiceRoleKey(e.target.value);
                        setClearServiceRoleKey(false);
                      }}
                      hint="Disimpan hanya di server (.bki-dev-config.json) dan tidak pernah dikirim ke browser."
                      rightSlot={
                        <button
                          type="button"
                          onClick={() => setShowServiceKey((v) => !v)}
                          className="p-1.5 text-gray-500 hover:text-gray-800 cursor-pointer"
                        >
                          {showServiceKey ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      }
                    />
                    {data.config.hasServiceRoleKey && !clearServiceRoleKey && (
                      <button
                        type="button"
                        onClick={() => setClearServiceRoleKey(true)}
                        className="text-xs font-medium text-[var(--danger)] hover:underline cursor-pointer"
                      >
                        Hapus Service Role Key tersimpan
                      </button>
                    )}
                    {clearServiceRoleKey && (
                      <p className="text-xs text-amber-700">
                        Service Role Key akan dihapus saat Anda menekan Simpan.
                      </p>
                    )}
                  </div>

                  <label className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncEnvLocal}
                      onChange={(e) => setSyncEnvLocal(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                    />
                    <span>
                      Sinkronkan juga ke file <code className="font-mono">.env.local</code> di server
                      (berguna agar konfigurasi bertahan saat rebuild produksi).
                    </span>
                  </label>

                  <div className="flex flex-wrap items-center gap-2.5 pt-2">
                    <Button
                      variant="primary"
                      loading={savingConfig}
                      loadingText="Menyimpan & menyambungkan…"
                      leftIcon={<Save size={15} />}
                      onClick={() => void handleSaveConfig()}
                    >
                      Simpan &amp; Terapkan Realtime
                    </Button>
                    <Button
                      variant="secondary"
                      loading={testingDb}
                      loadingText="Menguji tabel…"
                      leftIcon={<RefreshCw size={15} />}
                      onClick={() => void handleTestDbConnection()}
                    >
                      Uji Koneksi &amp; Cek Tabel
                    </Button>
                  </div>

                  {data.config.updatedAt && (
                    <p className="text-[11px] text-gray-500">
                      Terakhir diperbarui: {formatDateTimeWib(data.config.updatedAt)} oleh{" "}
                      <strong>{data.config.updatedBy ?? "dev"}</strong>
                    </p>
                  )}
                </CardBody>
              </Card>

              {/* Hasil Uji Koneksi 14 Tabel */}
              {dbCheckResult && (
                <Card>
                  <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-gray-900">
                        Hasil Pemeriksaan Kesehatan Database ({dbCheckResult.latencyMs} ms)
                      </h3>
                      <p className="text-xs text-gray-500">
                        Auth Gateway:{" "}
                        <strong
                          className={
                            dbCheckResult.authHealth.ok ? "text-emerald-700" : "text-red-700"
                          }
                        >
                          {dbCheckResult.authHealth.ok
                            ? "OK"
                            : dbCheckResult.authHealth.detail ?? "Gagal"}
                        </strong>{" "}
                        · Akses:{" "}
                        {dbCheckResult.usingServiceRole
                          ? "Service Role (Bypass RLS)"
                          : "Anon Key (Mengikuti RLS)"}
                      </p>
                    </div>
                    <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700">
                      {dbCheckResult.summary.reachableTables}/{dbCheckResult.summary.totalTables} tabel OK
                    </span>
                  </CardHeader>
                  <CardBody className="p-0">
                    <div className="divide-y divide-gray-100 max-h-80 overflow-y-auto">
                      {dbCheckResult.tables.map((t) => (
                        <div
                          key={t.table}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {t.ok ? (
                              <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
                            ) : (
                              <XCircle size={15} className="shrink-0 text-red-600" />
                            )}
                            <span className="font-mono font-medium text-gray-900 truncate">
                              public.{t.table}
                            </span>
                          </div>
                          <div className="text-right shrink-0">
                            {t.ok ? (
                              <span className="rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                                {t.count ?? 0} baris
                              </span>
                            ) : (
                              <span className="text-[11px] text-red-600 max-w-[260px] inline-block truncate">
                                {t.error ?? "Tidak dapat diakses"}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardBody>
                </Card>
              )}
            </div>

            {/* Monitor Realtime WebSocket */}
            <div className="space-y-6 lg:col-span-5">
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Radio size={17} className="text-[var(--primary)]" />
                      <h2 className="text-base font-semibold text-gray-900">
                        Monitor Realtime Live
                      </h2>
                    </div>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
                        rtStatus === "live"
                          ? "bg-emerald-100 text-emerald-800"
                          : rtStatus === "connecting"
                            ? "bg-amber-100 text-amber-800"
                            : rtStatus === "error"
                              ? "bg-red-100 text-red-800"
                              : "bg-gray-100 text-gray-700"
                      )}
                    >
                      {rtStatus === "live" ? <Wifi size={12} /> : <WifiOff size={12} />}
                      <span>{rtStatus.toUpperCase()}</span>
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    Pantau event <code className="font-mono">postgres_changes</code> dari Portal
                    Database secara langsung (sertifikat, dokumen, submission, order, notifikasi).
                  </p>
                </CardHeader>
                <CardBody className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {rtStatus === "live" || rtStatus === "connecting" ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={disconnectRealtimeMonitor}
                      >
                        Putuskan Monitor
                      </Button>
                    ) : (
                      <>
                        <Button
                          variant="primary"
                          size="sm"
                          leftIcon={<Radio size={14} />}
                          onClick={connectBridgeSseMonitor}
                        >
                          Monitor Bridge SSE
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={<Radio size={14} />}
                          onClick={connectRealtimeMonitor}
                        >
                          Monitor Supabase
                        </Button>
                      </>
                    )}
                    <Button
                      variant="tertiary"
                      size="sm"
                      leftIcon={<Trash2 size={14} />}
                      onClick={() => setRtEvents([])}
                    >
                      Bersihkan Log
                    </Button>
                  </div>

                  <div className="rounded-[var(--radius-md)] border border-slate-800 bg-slate-950 p-3 text-xs text-slate-200">
                    <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-2 text-[11px] text-slate-400">
                      <span>Stream Event Publikasi Supabase</span>
                      <span>{MONITORED_REALTIME_TABLES.length} tabel dipantau</span>
                    </div>
                    <div className="max-h-80 space-y-2 overflow-y-auto font-mono text-[11px]">
                      {rtEvents.length === 0 ? (
                        <p className="py-6 text-center text-slate-500">
                          {rtStatus === "live"
                            ? "Terhubung. Menunggu perubahan baris di database…"
                            : "Klik 'Hubungkan Monitor Realtime' untuk memantau event langsung."}
                        </p>
                      ) : (
                        rtEvents.map((ev) => (
                          <div
                            key={ev.id}
                            className="rounded border border-slate-800 bg-slate-900/80 px-2.5 py-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-sky-300">
                                {ev.eventType} · {ev.table}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {formatDateTimeWib(ev.at)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-slate-300 break-all">{ev.summary}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </CardBody>
              </Card>
            </div>
          </div>
        )}

        {/* TAB 2: EDIT AKUN DEVELOPER & AKUN PORTAL CUSTOMER */}
        {activeTab === "accounts" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-5">
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <KeyRound size={17} className="text-[var(--primary)]" />
                    <div>
                      <h2 className="text-base font-semibold text-gray-900">
                        Edit Akun Developer (Konsol Ini)
                      </h2>
                      <p className="text-xs text-gray-500">
                        Ubah user, kata sandi, kunci akses, &amp; URL masuk agar mudah diingat
                      </p>
                    </div>
                  </div>
                </CardHeader>
                <CardBody className="space-y-4">
                  <Input
                    label="User / Email Developer"
                    type="text"
                    disabled={!data.environment.canRotateDevUser}
                    placeholder="dev@bki-portal.id"
                    value={newDevUsername}
                    onChange={(e) => setNewDevUsername(e.target.value)}
                    hint={
                      !data.environment.canRotateDevUser
                        ? "Dikunci oleh env DEV_ACCESS_USER di Vercel."
                        : "Contoh: admin.dev@bki.co.id atau devbki"
                    }
                  />

                  <div className="space-y-1.5">
                    <Input
                      label="URL Rahasia Masuk Dev (Stealth Path)"
                      type="text"
                      disabled={!data.environment.canRotateDevStealthPath}
                      placeholder="/dev-bki-pontianak"
                      value={newDevStealthPath}
                      onChange={(e) => setNewDevStealthPath(e.target.value)}
                      hint={
                        !data.environment.canRotateDevStealthPath
                          ? "Dikunci oleh env DEV_ROUTE_SLUG di Vercel."
                          : "Hanya 4-64 huruf/angka/'-'/'_'. Halaman ini tidak muncul di menu publik."
                      }
                      rightSlot={
                        <button
                          type="button"
                          onClick={() => {
                            const origin =
                              typeof window !== "undefined" ? window.location.origin : "";
                            const clean = newDevStealthPath.startsWith("/")
                              ? newDevStealthPath
                              : `/${newDevStealthPath}`;
                            void navigator.clipboard?.writeText(`${origin}${clean}`);
                            notifyToast({
                              title: "Tautan masuk rahasia disalin",
                              description: `${origin}${clean}`,
                              tone: "info",
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[var(--primary)] hover:underline cursor-pointer"
                        >
                          <Copy size={13} />
                          <span>Salin</span>
                        </button>
                      }
                    />
                  </div>

                  <Input
                    label="Kata Sandi Dev Baru (min. 8 karakter)"
                    type={showNewDevPwd ? "text" : "password"}
                    disabled={!data.environment.canRotateDevPassword}
                    placeholder="Kosongkan jika tidak ingin mengganti"
                    value={newDevPassword}
                    onChange={(e) => setNewDevPassword(e.target.value)}
                    rightSlot={
                      <button
                        type="button"
                        onClick={() => setShowNewDevPwd((v) => !v)}
                        className="p-1.5 text-gray-500 hover:text-gray-800 cursor-pointer"
                      >
                        {showNewDevPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    }
                  />

                  <Input
                    label="Konfirmasi Kata Sandi Dev Baru"
                    type={showNewDevPwd ? "text" : "password"}
                    disabled={!data.environment.canRotateDevPassword}
                    placeholder="Ulangi kata sandi baru"
                    value={confirmDevPassword}
                    onChange={(e) => setConfirmDevPassword(e.target.value)}
                  />

                  <Input
                    label="Kunci Akses / PIN Dev Baru (min. 4 karakter)"
                    type={showNewDevKey ? "text" : "password"}
                    disabled={!data.environment.canRotateDevKey}
                    placeholder="Kosongkan jika tidak ingin mengganti"
                    value={newDevAccessKey}
                    onChange={(e) => setNewDevAccessKey(e.target.value)}
                    hint={
                      !data.environment.canRotateDevKey
                        ? "Dikunci oleh env DEV_ACCESS_KEY di Vercel."
                        : "Mis. BKI2026 atau kode rahasia yang mudah diingat."
                    }
                    rightSlot={
                      <button
                        type="button"
                        onClick={() => setShowNewDevKey((v) => !v)}
                        className="p-1.5 text-gray-500 hover:text-gray-800 cursor-pointer"
                      >
                        {showNewDevKey ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    }
                  />

                  {pwdMessage && (
                    <p
                      className={cn(
                        "text-xs font-medium",
                        pwdMessage.tone === "ok" ? "text-emerald-700" : "text-red-600"
                      )}
                    >
                      {pwdMessage.text}
                    </p>
                  )}

                  <Button
                    variant="primary"
                    loading={savingConfig}
                    loadingText="Menyimpan kredensial…"
                    leftIcon={<Save size={15} />}
                    onClick={() => void handleSaveConfig({ includePassword: true })}
                  >
                    Simpan Akun Developer
                  </Button>
                </CardBody>
              </Card>

              <Card className="lg:col-span-7">
                <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-gray-900">
                      Kelola &amp; Edit Akun Portal Customer
                    </h2>
                    <p className="text-xs text-gray-500">
                      Sumber:{" "}
                      <strong className="uppercase">{accountsSource}</strong>{" "}
                      {accountsWritable
                        ? "(Edit langsung ke Supabase terpadu)"
                        : "(Hanya baca — isi SUPABASE_SERVICE_ROLE_KEY untuk edit langsung)"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={accountsLoading}
                      leftIcon={<RefreshCw size={14} />}
                      onClick={() => void fetchPortalAccounts()}
                    >
                      Muat Ulang
                    </Button>
                    {accountsWritable && (
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<Plus size={14} />}
                        onClick={openCreateAccountModal}
                      >
                        Tambah Akun
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardBody className="space-y-4">
                  <Input
                    label="Cari Akun (Nama / Email)"
                    placeholder="Ketik nama atau email akun…"
                    value={accountSearch}
                    onChange={(e) => setAccountSearch(e.target.value)}
                  />

                  {portalAccounts.length === 0 ? (
                    <div className="rounded-[var(--radius-md)] border border-dashed border-gray-300 p-6 text-center text-xs text-gray-500">
                      Belum ada akun portal yang dimuat atau tabel <code className="font-mono">portal_users</code> masih kosong.
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-200 rounded-[var(--radius-md)] border border-gray-200 max-h-[460px] overflow-y-auto">
                      {portalAccounts
                        .filter((acc) => {
                          const q = accountSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            acc.full_name.toLowerCase().includes(q) ||
                            acc.email.toLowerCase().includes(q)
                          );
                        })
                        .map((acc) => {
                          const comp = companyOptions.find((c) => c.id === acc.company_id);
                          return (
                            <div
                              key={acc.id}
                              className="flex flex-col gap-2 p-3 text-xs sm:flex-row sm:items-center sm:justify-between hover:bg-gray-50"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold text-gray-900">
                                    {acc.full_name}
                                  </span>
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                                    {acc.role}
                                  </span>
                                  <span
                                    className={cn(
                                      "rounded px-1.5 py-0.5 text-[11px] font-medium",
                                      acc.status === "aktif"
                                        ? "bg-emerald-50 text-emerald-700"
                                        : "bg-gray-100 text-gray-600"
                                    )}
                                  >
                                    {acc.status}
                                  </span>
                                  {acc.mfa_enabled && (
                                    <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-700">
                                      MFA Aktif
                                    </span>
                                  )}
                                </div>
                                <p className="font-mono text-gray-600 truncate">{acc.email}</p>
                                <p className="text-gray-500 truncate">
                                  {comp?.name ?? acc.company_id} · Cakupan:{" "}
                                  {acc.access_scope === "perusahaan_saja"
                                    ? "Perusahaan saja"
                                    : "Induk & Anak"}
                                </p>
                              </div>

                              {accountsWritable && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    leftIcon={<Pencil size={13} />}
                                    onClick={() => openEditAccountModal(acc)}
                                  >
                                    Edit
                                  </Button>
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    leftIcon={<Trash2 size={13} />}
                                    onClick={() => void handleDeletePortalAccount(acc)}
                                  >
                                    Hapus
                                  </Button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}
                </CardBody>
              </Card>
            </div>
          </div>
        )}

        {/* TAB 3: PEMELIHARAAN & PENGATURAN WEB */}
        {activeTab === "web" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Settings2 size={17} className="text-[var(--primary)]" />
                    <h2 className="text-base font-semibold text-gray-900">
                      Kontrol Pemeliharaan &amp; Operasional Web
                    </h2>
                  </div>
                </CardHeader>
                <CardBody className="space-y-5">
                  <div className="flex items-start justify-between gap-4 rounded-[var(--radius-md)] border border-amber-200 bg-amber-50/70 p-4">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">
                        Mode Pemeliharaan (Maintenance Mode)
                      </p>
                      <p className="mt-0.5 text-xs text-gray-600">
                        Jika aktif, seluruh pengguna customer dialihkan ke halaman pemeliharaan,
                        sementara akun dev (<code className="font-mono">/dev</code>) tetap dapat
                        mengelola dan meninjau portal.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      aria-label="Aktifkan Mode Pemeliharaan"
                      checked={maintenanceMode}
                      onChange={(e) => setMaintenanceMode(e.target.checked)}
                      className="mt-1 h-5 w-5 shrink-0 accent-amber-600 cursor-pointer"
                    />
                  </div>

                  <Textarea
                    label="Pesan Pemeliharaan untuk Customer"
                    rows={3}
                    value={maintenanceMessage}
                    onChange={(e) => setMaintenanceMessage(e.target.value)}
                  />

                  <Input
                    label="Banner Pengumuman Operasional (Opsional)"
                    placeholder="Contoh: Jadwal sinkronisasi database BKI Komersil pukul 22.00 WIB."
                    value={announcementBanner}
                    onChange={(e) => setAnnouncementBanner(e.target.value)}
                    hint="Jika diisi, banner informasi tampil di bagian atas semua halaman portal."
                  />

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="Interval Polling Fallback (detik)"
                      type="number"
                      min={5}
                      max={300}
                      value={realtimePollIntervalSec}
                      onChange={(e) => setRealtimePollIntervalSec(Number(e.target.value))}
                    />
                    <Input
                      label="Batas Idle Logout Otomatis (menit)"
                      type="number"
                      min={5}
                      max={240}
                      value={idleTimeoutMinutes}
                      onChange={(e) => setIdleTimeoutMinutes(Number(e.target.value))}
                    />
                  </div>

                  <label className="flex items-center gap-2.5 text-sm text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={realtimeEnabled}
                      onChange={(e) => setRealtimeEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[var(--primary)]"
                    />
                    <span>Aktifkan langganan Supabase Realtime pada portal customer</span>
                  </label>

                  <div className="pt-1">
                    <Button
                      variant="primary"
                      loading={savingConfig}
                      loadingText="Menyimpan pengaturan…"
                      leftIcon={<Save size={15} />}
                      onClick={() => void handleSaveConfig()}
                    >
                      Simpan Pengaturan Web
                    </Button>
                  </div>
                </CardBody>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <KeyRound size={17} className="text-[var(--primary)]" />
                    <h2 className="text-base font-semibold text-gray-900">
                      Keamanan &amp; Edit Akun Developer
                    </h2>
                  </div>
                </CardHeader>
                <CardBody className="space-y-3">
                  <p className="text-xs text-gray-600">
                    Akun aktif: <strong className="font-mono">{devUsername}</strong> · Jalur masuk rahasia:{" "}
                    <strong className="font-mono">{data.config.devStealthPath ?? "/ops-bki-sys-7q9x"}</strong>
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<KeyRound size={14} />}
                    onClick={() => setActiveTab("accounts")}
                  >
                    Buka Menu Edit Akun &amp; Kredensial
                  </Button>
                </CardBody>
              </Card>
            </div>

            <div className="space-y-6 lg:col-span-5">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Server size={17} className="text-[var(--primary)]" />
                    <h2 className="text-base font-semibold text-gray-900">
                      Diagnostik Environment Server
                    </h2>
                  </div>
                </CardHeader>
                <CardBody className="space-y-2.5 text-xs">
                  {[
                    {
                      label: "File .env.local",
                      ok: data.environment.hasEnvLocal,
                      text: data.environment.hasEnvLocal ? "Tersedia" : "Belum ada",
                    },
                    {
                      label: "NEXT_PUBLIC_SUPABASE_URL",
                      ok: data.environment.hasEnvSupabaseUrl,
                      text: data.environment.hasEnvSupabaseUrl ? "Terpasang di env" : "Pakai runtime / kosong",
                    },
                    {
                      label: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
                      ok: data.environment.hasEnvSupabaseAnonKey,
                      text: data.environment.hasEnvSupabaseAnonKey
                        ? "Terpasang di env"
                        : "Pakai runtime / kosong",
                    },
                    {
                      label: "SUPABASE_SERVICE_ROLE_KEY",
                      ok: data.environment.hasEnvServiceRoleKey || data.config.hasServiceRoleKey,
                      text: data.environment.hasEnvServiceRoleKey
                        ? "Terpasang di env"
                        : data.config.hasServiceRoleKey
                          ? "Terpasang di runtime"
                          : "Belum diisi",
                    },
                    {
                      label: "Gerbang PORTAL_ACCESS_PASSWORD",
                      ok: data.environment.portalGateEnabled,
                      text: data.environment.portalGateEnabled ? "Aktif" : "Nonaktif",
                    },
                    {
                      label: "DEV_ACCESS_USER / PASSWORD (env)",
                      ok: data.environment.usingCustomDevEnv,
                      text: data.environment.usingCustomDevEnv
                        ? "Kustom via env"
                        : "Default lokal + runtime hash",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between rounded-[var(--radius-sm)] border border-gray-100 bg-gray-50 px-3 py-2"
                    >
                      <span className="font-mono text-gray-700">{item.label}</span>
                      <span
                        className={cn(
                          "font-semibold",
                          item.ok ? "text-emerald-700" : "text-gray-600"
                        )}
                      >
                        {item.text}
                      </span>
                    </div>
                  ))}
                  <div className="pt-2 text-[11px] text-gray-500 space-y-1">
                    <p>
                      App URL: <code className="font-mono">{data.environment.appUrl}</code>
                    </p>
                    <p>
                      Timezone: <code className="font-mono">{data.environment.timezone}</code>
                    </p>
                  </div>
                </CardBody>
              </Card>
            </div>
          </div>
        )}

        {/* TAB 3: INSPEKSI DATABASE & SNAPSHOT */}
        {activeTab === "inspect" && (
          <div className="space-y-6">
            <Card>
              <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">
                    Inspeksi Data Portal Database (Live)
                  </h2>
                  <p className="text-xs text-gray-500">
                    Periksa ringkasan perusahaan, pengguna portal, <code className="font-mono">app_settings</code>,
                    dan <code className="font-mono">audit_logs</code> langsung dari database Supabase.
                  </p>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  loading={inspectLoading}
                  loadingText="Memuat…"
                  leftIcon={<RefreshCw size={14} />}
                  onClick={() => void handleInspectDatabase()}
                >
                  Muat Inspeksi Database Live
                </Button>
              </CardHeader>
              <CardBody className="space-y-4">
                {inspectError && (
                  <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                    <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                    <span>{inspectError}</span>
                  </div>
                )}

                {!inspectResult && !inspectError && (
                  <p className="text-xs text-gray-500">
                    Klik tombol &ldquo;Muat Inspeksi Database Live&rdquo; untuk membaca status data
                    dari Supabase. Untuk membaca seluruh tenant tanpa terhalang RLS portal, pasang
                    Service Role Key pada tab Koneksi Database.
                  </p>
                )}

                {inspectResult && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                      <span>
                        Diambil: {formatDateTimeWib(inspectResult.fetchedAt)} · Mode:{" "}
                        <strong>
                          {inspectResult.usingServiceRole
                            ? "Service Role (Akses Penuh)"
                            : "Anon Key (Terbatas RLS)"}
                        </strong>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      <div className="rounded-[var(--radius-md)] border border-gray-200 p-3.5">
                        <p className="text-xs font-semibold text-gray-700">Status Sertifikat</p>
                        <pre className="mt-2 text-xs text-gray-600 whitespace-pre-wrap">
                          {inspectResult.breakdowns.certificates
                            ? JSON.stringify(inspectResult.breakdowns.certificates, null, 2)
                            : "Tidak tersedia / dibatasi RLS"}
                        </pre>
                      </div>
                      <div className="rounded-[var(--radius-md)] border border-gray-200 p-3.5">
                        <p className="text-xs font-semibold text-gray-700">Status Submission</p>
                        <pre className="mt-2 text-xs text-gray-600 whitespace-pre-wrap">
                          {inspectResult.breakdowns.submissions
                            ? JSON.stringify(inspectResult.breakdowns.submissions, null, 2)
                            : "Tidak tersedia / dibatasi RLS"}
                        </pre>
                      </div>
                      <div className="rounded-[var(--radius-md)] border border-gray-200 p-3.5">
                        <p className="text-xs font-semibold text-gray-700">Status Order</p>
                        <pre className="mt-2 text-xs text-gray-600 whitespace-pre-wrap">
                          {inspectResult.breakdowns.orders
                            ? JSON.stringify(inspectResult.breakdowns.orders, null, 2)
                            : "Tidak tersedia / dibatasi RLS"}
                        </pre>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div className="rounded-[var(--radius-md)] border border-gray-200 p-3.5">
                        <p className="text-xs font-semibold text-gray-900">
                          app_settings ({inspectResult.appSettings.rows.length})
                        </p>
                        {inspectResult.appSettings.error ? (
                          <p className="mt-2 text-xs text-amber-700">
                            {inspectResult.appSettings.error}
                          </p>
                        ) : (
                          <div className="mt-2 max-h-48 overflow-y-auto space-y-1.5 text-xs">
                            {inspectResult.appSettings.rows.map((row) => (
                              <div
                                key={String(row.key)}
                                className="rounded bg-gray-50 px-2.5 py-1.5 font-mono"
                              >
                                <span className="font-semibold text-gray-900">
                                  {String(row.key)}
                                </span>
                                : {JSON.stringify(row.value)}
                              </div>
                            ))}
                          </div>
                        )}

                        {inspectResult.usingServiceRole && (
                          <form
                            onSubmit={handleUpsertSetting}
                            className="mt-3 space-y-2 border-t border-gray-100 pt-3"
                          >
                            <p className="text-[11px] font-semibold text-gray-700">
                              Tambah / Ubah app_settings
                            </p>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <Input
                                placeholder="Key (mis. portal_base_url)"
                                value={settingKey}
                                onChange={(e) => setSettingKey(e.target.value)}
                              />
                              <Input
                                placeholder='JSON value (mis. "https://...")'
                                value={settingJson}
                                onChange={(e) => setSettingJson(e.target.value)}
                              />
                            </div>
                            <Button
                              type="submit"
                              variant="secondary"
                              size="sm"
                              loading={savingSetting}
                            >
                              Simpan app_settings
                            </Button>
                          </form>
                        )}
                      </div>

                      <div className="rounded-[var(--radius-md)] border border-gray-200 p-3.5">
                        <p className="text-xs font-semibold text-gray-900">
                          Log Audit Terbaru ({inspectResult.auditLogs.rows.length})
                        </p>
                        {inspectResult.auditLogs.error ? (
                          <p className="mt-2 text-xs text-amber-700">
                            {inspectResult.auditLogs.error}
                          </p>
                        ) : (
                          <div className="mt-2 max-h-64 overflow-y-auto space-y-1.5 text-xs">
                            {inspectResult.auditLogs.rows.map((row) => (
                              <div
                                key={String(row.id)}
                                className="flex items-center justify-between gap-2 rounded bg-gray-50 px-2.5 py-1.5"
                              >
                                <span className="font-mono text-gray-800 truncate">
                                  {String(row.action)} · {String(row.entity)}
                                </span>
                                <span className="shrink-0 text-[11px] text-gray-500">
                                  {formatDateTimeWib(String(row.at))}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </CardBody>
            </Card>

            {/* Perawatan Snapshot Lokal Browser */}
            <Card>
              <CardHeader>
                <h2 className="text-base font-semibold text-gray-900">
                  Perawatan Snapshot Lokal Browser (Mode Pratinjau / Fallback)
                </h2>
              </CardHeader>
              <CardBody className="space-y-4">
                {localSnapshotStats ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
                    {[
                      ["Perusahaan", localSnapshotStats.companies],
                      ["Pengguna", localSnapshotStats.users],
                      ["Sertifikat", localSnapshotStats.certificates],
                      ["Dokumen", localSnapshotStats.documents],
                      ["Submission", localSnapshotStats.submissions],
                      ["Order", localSnapshotStats.orders],
                    ].map(([label, val]) => (
                      <div
                        key={String(label)}
                        className="rounded-[var(--radius-sm)] border border-gray-200 bg-gray-50 p-2.5"
                      >
                        <p className="text-gray-500">{label}</p>
                        <p className="mt-0.5 text-base font-semibold text-gray-900">{val}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-500">
                    Belum ada snapshot lokal tersimpan di browser ini.
                  </p>
                )}

                <div className="flex flex-wrap gap-2.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Download size={14} />}
                    onClick={handleExportLocalSnapshot}
                  >
                    Ekspor Snapshot JSON
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<RotateCcw size={14} />}
                    onClick={() => void handleResetLocalSnapshot()}
                  >
                    Kosongkan Cache Snapshot Lokal
                  </Button>
                  <Button
                    variant="tertiary"
                    size="sm"
                    onClick={handleClearLocalLockout}
                  >
                    Bersihkan Lockout Login Lokal
                  </Button>
                </div>
              </CardBody>
            </Card>
          </div>
        )}
      </main>

      <Dialog
        open={accountModalMode !== null}
        onClose={() => setAccountModalMode(null)}
        title={
          accountModalMode === "create"
            ? "Tambah Akun Portal Customer"
            : `Edit Akun — ${accountForm.email}`
        }
        description="Perubahan disimpan langsung ke tabel portal_users pada Supabase terpadu."
      >
        <form onSubmit={(e) => void handleSavePortalAccount(e)} className="space-y-3.5">
          {accountError && (
            <div className="rounded-[var(--radius-sm)] border border-red-200 bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]">
              {accountError}
            </div>
          )}

          {accountModalMode === "create" && (
            <Select
              label="Perusahaan"
              required
              value={accountForm.company_id}
              onChange={(e) =>
                setAccountForm({ ...accountForm, company_id: e.target.value })
              }
            >
              <option value="">— Pilih Perusahaan —</option>
              {companyOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.code ? `(${c.code})` : ""}
                </option>
              ))}
            </Select>
          )}

          <Input
            label="Nama Lengkap"
            required
            value={accountForm.full_name}
            onChange={(e) => setAccountForm({ ...accountForm, full_name: e.target.value })}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Email Login"
              type="email"
              required
              value={accountForm.email}
              onChange={(e) => setAccountForm({ ...accountForm, email: e.target.value })}
            />
            <Input
              label="No. Telepon / WhatsApp"
              value={accountForm.phone}
              onChange={(e) => setAccountForm({ ...accountForm, phone: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Peran (Role)"
              value={accountForm.role}
              onChange={(e) =>
                setAccountForm({
                  ...accountForm,
                  role: e.target.value as ManagedPortalUser["role"],
                })
              }
            >
              <option value="company_admin">Admin Perusahaan</option>
              <option value="company_staff">Staf Operasional</option>
              <option value="company_viewer">Viewer (Baca Saja)</option>
            </Select>

            <Select
              label="Cakupan Akses Data"
              value={accountForm.access_scope}
              onChange={(e) =>
                setAccountForm({
                  ...accountForm,
                  access_scope: e.target.value as "induk_dan_anak" | "perusahaan_saja",
                })
              }
            >
              <option value="induk_dan_anak">Induk &amp; Semua Anak Perusahaan</option>
              <option value="perusahaan_saja">Perusahaan Sendiri Saja</option>
            </Select>
          </div>

          {accountModalMode === "edit" && (
            <Select
              label="Status Akun"
              value={accountForm.status}
              onChange={(e) =>
                setAccountForm({
                  ...accountForm,
                  status: e.target.value as ManagedPortalUser["status"],
                })
              }
            >
              <option value="aktif">Aktif</option>
              <option value="nonaktif">Nonaktif</option>
              <option value="diundang">Diundang</option>
            </Select>
          )}

          <Input
            label={
              accountModalMode === "create"
                ? "Kata Sandi (min. 6 karakter)"
                : "Kata Sandi Baru (opsional, min. 6 karakter)"
            }
            type="text"
            required={accountModalMode === "create"}
            placeholder={
              accountModalMode === "create"
                ? "Isi kata sandi yang mudah diingat"
                : "Kosongkan bila tidak mengganti kata sandi"
            }
            value={accountForm.password}
            onChange={(e) => setAccountForm({ ...accountForm, password: e.target.value })}
          />

          {accountModalMode === "edit" && (
            <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={accountForm.reset_mfa}
                onChange={(e) =>
                  setAccountForm({ ...accountForm, reset_mfa: e.target.checked })
                }
              />
              <span>Reset MFA / Google Authenticator akun ini</span>
            </label>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-gray-100 pt-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setAccountModalMode(null)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={accountSaving}
              loadingText="Menyimpan…"
            >
              Simpan Akun
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

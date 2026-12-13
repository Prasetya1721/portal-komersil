import crypto from "node:crypto";
import type {
  Certificate,
  CertificateDocument,
  CertificateType,
  Company,
  Order,
  OrderStatusHistoryEntry,
  PortalNotification,
  PortalReminderLog,
  PortalUser,
  Submission,
} from "@/types/database";
import type { LocalDatabaseSnapshot } from "@/lib/seed-data";
import { getEffectiveBridgeCredentials } from "@/lib/runtime-config";
import { signSyncPayload } from "@/lib/sync-events-bus";

interface UpstreamSnapshotPayload {
  server_time: string;
  mode?: string;
  realtime_channel?: string;
  certificate_types?: CertificateType[];
  companies?: Array<Record<string, unknown>>;
  certificates?: Certificate[];
  certificate_documents?: CertificateDocument[];
  submissions?: Array<Record<string, unknown>>;
  orders?: Array<Record<string, unknown>>;
  order_status_history?: OrderStatusHistoryEntry[];
  notifications?: PortalNotification[];
  reminders?: PortalReminderLog[];
}

export async function fetchDatabaseSnapshotFromBridge(params?: {
  companyId?: string | null;
  since?: string | null;
}): Promise<{
  ok: true;
  snapshot: LocalDatabaseSnapshot;
  serverTime: string;
  latencyMs: number;
  counts: Record<string, number>;
} | {
  ok: false;
  status: number;
  error: string;
  latencyMs: number;
}> {
  const { databaseApiUrl, syncSecret, hasValidBridge } = getEffectiveBridgeCredentials();
  if (!hasValidBridge) {
    return {
      ok: false,
      status: 400,
      error: "Koneksi Web Database Bridge belum dikonfigurasi (URL & BKI_SYNC_SECRET diperlukan).",
      latencyMs: 0,
    };
  }

  const targetUrl = new URL(`${databaseApiUrl}/api/portal-sync/snapshot`);
  if (params?.companyId) targetUrl.searchParams.set("company_id", params.companyId);
  if (params?.since) targetUrl.searchParams.set("since", params.since);

  const started = Date.now();
  try {
    const res = await fetch(targetUrl.toString(), {
      method: "GET",
      headers: {
        "X-BKI-Sync-Secret": syncSecret,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    const latencyMs = Date.now() - started;
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      return {
        ok: false,
        status: res.status,
        error: errJson?.error ?? `HTTP ${res.status} dari ${databaseApiUrl}`,
        latencyMs,
      };
    }

    const raw = (await res.json()) as UpstreamSnapshotPayload;
    const companies: Company[] = (raw.companies ?? []).map((c) => ({
      id: String(c.id),
      parent_company_id: (c.parent_company_id as string | null) ?? null,
      code: (c.code as string | null) ?? null,
      name: String(c.name ?? ""),
      npwp: (c.npwp as string | null) ?? null,
      address: (c.address as string | null) ?? null,
      city: (c.city as string | null) ?? null,
      province: (c.province as string | null) ?? null,
      industry: (c.industry as string | null) ?? null,
      pic_name: (c.pic_name as string | null) ?? null,
      pic_title: (c.pic_title as string | null) ?? null,
      pic_email: (c.pic_email as string | null) ?? null,
      pic_whatsapp: (c.pic_whatsapp as string | null) ?? null,
      backup_pic_name: (c.backup_pic_name as string | null) ?? null,
      backup_pic_email: (c.backup_pic_email as string | null) ?? null,
      backup_pic_whatsapp: (c.backup_pic_whatsapp as string | null) ?? null,
      extra_reminder_emails: Array.isArray(c.extra_reminder_emails)
        ? (c.extra_reminder_emails as string[])
        : [],
      reminder_channels: Array.isArray(c.reminder_channels)
        ? (c.reminder_channels as Company["reminder_channels"])
        : ["EMAIL", "INAPP"],
      account_officer_id: (c.account_officer_id as string | null) ?? null,
      account_officer: null,
      status: (c.status as "aktif" | "nonaktif") ?? "aktif",
      updated_at: String(c.updated_at ?? raw.server_time),
      version: Number(c.version ?? 1),
    }));

    // Derive PortalUser accounts from synced companies (PIC & Backup PIC) so customer login
    // works out-of-the-box with companies from database-bki.vercel.app
    const derivedUsers: PortalUser[] = [];
    const passwords: Record<string, string> = {};
    const seenEmails = new Set<string>();

    for (const co of companies) {
      if (co.pic_email && !seenEmails.has(co.pic_email.toLowerCase())) {
        const email = co.pic_email.toLowerCase();
        seenEmails.add(email);
        derivedUsers.push({
          id: `bridge-admin-${co.id}`,
          company_id: co.id,
          full_name: co.pic_name || `Admin ${co.name}`,
          email,
          phone: co.pic_whatsapp,
          role: "company_admin",
          status: "aktif",
          last_login_at: raw.server_time,
          mfa_enabled: false,
          created_at: co.updated_at,
          updated_at: co.updated_at,
          version: 1,
        });
        passwords[email] = "BkiPortal#2026!";
      }
      if (co.backup_pic_email && !seenEmails.has(co.backup_pic_email.toLowerCase())) {
        const email = co.backup_pic_email.toLowerCase();
        seenEmails.add(email);
        derivedUsers.push({
          id: `bridge-staff-${co.id}`,
          company_id: co.id,
          full_name: co.backup_pic_name || `Staf ${co.name}`,
          email,
          phone: co.backup_pic_whatsapp,
          role: "company_staff",
          status: "aktif",
          last_login_at: null,
          mfa_enabled: false,
          created_at: co.updated_at,
          updated_at: co.updated_at,
          version: 1,
        });
        passwords[email] = "BkiPortal#2026!";
      }
    }

    const submissions: Submission[] = (raw.submissions ?? []).map((s) => {
      const formData =
        s.form_data && typeof s.form_data === "object"
          ? (s.form_data as Record<string, string>)
          : {};
      const poNumber =
        (s.po_number as string | null) ??
        (formData.nomor_po?.trim() || null);
      const poDate =
        (s.po_date as string | null) ??
        (formData.tanggal_po?.trim() || null);
      return {
        id: String(s.id),
        number: (s.number as string | null) ?? null,
        company_id: String(s.company_id),
        certificate_type_id: String(s.certificate_type_id),
        type: s.type === "PERPANJANGAN" ? "PERPANJANGAN" : "BARU",
        renewal_of_certificate_id: (s.renewal_of_certificate_id as string | null) ?? null,
        status: (s.status as Submission["status"]) ?? "DIKIRIM",
        object_description: (s.object_description as string | null) ?? null,
        location: (s.location as string | null) ?? null,
        preferred_date: (s.preferred_date as string | null) ?? null,
        field_contact_name: (s.field_contact_name as string | null) ?? null,
        field_contact_phone: (s.field_contact_phone as string | null) ?? null,
        po_number: poNumber,
        po_date: poDate,
        form_data: formData,
        review_note: (s.review_note as string | null) ?? null,
        submitted_at: (s.submitted_at as string | null) ?? null,
        submitted_by: (s.submitted_by as string | null) ?? null,
        reviewed_at: (s.reviewed_at as string | null) ?? null,
        created_at: String(s.created_at ?? raw.server_time),
        updated_at: String(s.updated_at ?? raw.server_time),
        version: Number(s.version ?? 1),
      };
    });

    const subMap = new Map(submissions.map((s) => [s.id, s]));
    const docsList = raw.certificate_documents ?? [];

    const orders: Order[] = (raw.orders ?? []).map((o) => {
      const subId = String(o.submission_id);
      const linkedSub = subMap.get(subId);
      const poNumber =
        (o.po_number as string | null) ??
        linkedSub?.po_number ??
        null;
      const poDate =
        (o.po_date as string | null) ??
        linkedSub?.po_date ??
        null;
      const poDoc = docsList.find(
        (d) =>
          (d.order_id === String(o.id) || d.submission_id === subId) &&
          (d.document_key === "dokumen_po" || /po|purchase/i.test(d.file_name))
      );
      const explicitPoStatus = o.po_status as Order["po_status"] | undefined;
      const derivedPoStatus: NonNullable<Order["po_status"]> =
        explicitPoStatus ??
        (o.status === "SELESAI" ||
        o.status === "PENERBITAN" ||
        o.status === "PEMERIKSAAN" ||
        o.status === "PENJADWALAN"
          ? poNumber || poDoc
            ? "PO_TERVERIFIKASI"
            : "PO_TERVERIFIKASI"
          : poNumber || poDoc
            ? "PO_DIUNGGAH"
            : "MENUNGGU_PO");

      return {
        id: String(o.id),
        number: (o.number as string | null) ?? null,
        submission_id: subId,
        company_id: String(o.company_id),
        certificate_type_id: String(o.certificate_type_id),
        status: (o.status as Order["status"]) ?? "DITERIMA",
        po_number: poNumber,
        po_date: poDate,
        po_status: derivedPoStatus,
        po_document_id: (o.po_document_id as string | null) ?? poDoc?.id ?? null,
        assigned_surveyor_name: (o.assigned_surveyor_name as string | null) ?? null,
        account_officer_id: (o.account_officer_id as string | null) ?? null,
        scheduled_at: (o.scheduled_at as string | null) ?? null,
        resulting_certificate_id: (o.resulting_certificate_id as string | null) ?? null,
        completed_at: (o.completed_at as string | null) ?? null,
        created_at: String(o.created_at ?? raw.server_time),
        updated_at: String(o.updated_at ?? raw.server_time),
        version: Number(o.version ?? 1),
      };
    });

    const snapshot: LocalDatabaseSnapshot = {
      companies,
      users: derivedUsers,
      certificateTypes: (raw.certificate_types ?? []).map((t) => ({
        ...t,
        required_documents: Array.isArray(t.required_documents) ? t.required_documents : [],
        submission_form_schema: t.submission_form_schema ?? {},
      })),
      certificates: raw.certificates ?? [],
      documents: raw.certificate_documents ?? [],
      reminders: raw.reminders ?? [],
      submissions,
      orders,
      orderHistory: raw.order_status_history ?? [],
      notifications: raw.notifications ?? [],
      changeRequests: [],
      securityLogs: {},
      passwords,
      invitations: [],
    };

    return {
      ok: true,
      snapshot,
      serverTime: raw.server_time,
      latencyMs,
      counts: {
        companies: snapshot.companies.length,
        certificateTypes: snapshot.certificateTypes.length,
        certificates: snapshot.certificates.length,
        documents: snapshot.documents.length,
        submissions: snapshot.submissions.length,
        orders: snapshot.orders.length,
        notifications: snapshot.notifications.length,
        reminders: snapshot.reminders.length,
      },
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: err instanceof Error ? err.message : "Gagal menghubungi Web Database.",
      latencyMs: Date.now() - started,
    };
  }
}

export async function postWebhookToDatabaseBridge(
  eventType: string,
  data?: Record<string, unknown>
): Promise<{ ok: boolean; status: number; latencyMs: number; payload?: unknown; error?: string }> {
  const { databaseApiUrl, syncSecret, hasValidBridge } = getEffectiveBridgeCredentials();
  if (!hasValidBridge) {
    return {
      ok: false,
      status: 400,
      latencyMs: 0,
      error: "Web Database Bridge belum dikonfigurasi.",
    };
  }

  const eventId = crypto.randomUUID();
  const bodyStr = JSON.stringify({
    event_id: eventId,
    event: eventType,
    data: data ?? {},
    at: new Date().toISOString(),
    source: "certtrack-portal",
    ping: eventType === "ping",
  });

  const started = Date.now();
  try {
    const res = await fetch(`${databaseApiUrl}/api/portal-sync/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-BKI-Event-Id": eventId,
        "X-BKI-Sync-Secret": syncSecret,
        "X-BKI-Signature": signSyncPayload(syncSecret, bodyStr),
      },
      body: bodyStr,
      signal: AbortSignal.timeout(8000),
    });

    const latencyMs = Date.now() - started;
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        latencyMs,
        error: json?.error ?? `HTTP ${res.status}`,
      };
    }
    return { ok: true, status: res.status, latencyMs, payload: json };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : "Gagal mengirim webhook ke Web Database.",
    };
  }
}

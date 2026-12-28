import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { getEffectiveSupabaseCredentials } from "@/lib/runtime-config";
import type { LocalDatabaseSnapshot } from "@/lib/seed-data";
import type {
  Certificate,
  CertificateDocument,
  CertificateType,
  Company,
  CompanyChangeRequest,
  OrderStatus,
  OrderStatusHistoryEntry,
  PortalAccessScope,
  PortalNotification,
  PortalReminderLog,
  PortalUser,
  PoStatus,
  ReminderChannel,
  Submission,
} from "@/types/database";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function hashPortalPassword(plain: string): string {
  return crypto.createHash("sha256").update(`certtrack:${plain}`).digest("hex");
}

function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function verifyPortalTotpCode(secret: string, candidateCode: string): boolean {
  const clean = candidateCode.replace(/[\s-]/g, "").trim();
  if (!/^\d{6}$/.test(clean)) return false;
  const key = decodeBase32(secret);
  const nowMs = Date.now();
  for (const offset of [-1, 0, 1]) {
    const counter = Math.floor((nowMs + offset * 30_000) / 1000 / 30);
    const counterBuf = Buffer.alloc(8);
    counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
    counterBuf.writeUInt32BE(counter >>> 0, 4);
    const hmac = crypto.createHmac("sha1", key).update(counterBuf).digest();
    const pos = hmac[hmac.length - 1] & 0x0f;
    const binary =
      ((hmac[pos] & 0x7f) << 24) |
      ((hmac[pos + 1] & 0xff) << 16) |
      ((hmac[pos + 2] & 0xff) << 8) |
      (hmac[pos + 3] & 0xff);
    const expected = String(binary % 1_000_000).padStart(6, "0");
    if (
      crypto.timingSafeEqual(Buffer.from(clean, "utf8"), Buffer.from(expected, "utf8"))
    ) {
      return true;
    }
  }
  return false;
}

export function getUnifiedSupabaseAdminClient() {
  const { url, serviceRoleKey } = getEffectiveSupabaseCredentials();
  if (!url || !serviceRoleKey) return null;
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function authenticateUnifiedSupabasePortalUser(params: {
  email: string;
  password: string;
  code?: string;
}): Promise<
  | { ok: true; mfaRequired: boolean; user: PortalUser; company: Company }
  | { ok: false; status: number; error: string }
> {
  const client = getUnifiedSupabaseAdminClient();
  if (!client) {
    return {
      ok: false,
      status: 503,
      error: "Koneksi Supabase Service Role belum dikonfigurasi pada server Portal.",
    };
  }

  const email = params.email.trim().toLowerCase();
  const { data: userRow, error: userErr } = await client
    .from("portal_users")
    .select("*")
    .ilike("email", email)
    .maybeSingle();

  if (userErr || !userRow) {
    return { ok: false, status: 401, error: "Akun Portal tidak ditemukan di Supabase." };
  }
  if (userRow.status !== "aktif") {
    return {
      ok: false,
      status: 403,
      error: "Akun belum diaktifkan atau dinonaktifkan.",
    };
  }

  const expectedHash = typeof userRow.password_hash === "string" ? userRow.password_hash : "";
  if (!expectedHash || hashPortalPassword(params.password) !== expectedHash) {
    return { ok: false, status: 401, error: "Email atau kata sandi tidak sesuai." };
  }

  const { data: compRow, error: compErr } = await client
    .from("companies")
    .select("*")
    .eq("id", String(userRow.company_id))
    .is("deleted_at", null)
    .maybeSingle();

  if (compErr || !compRow || compRow.status !== "aktif") {
    return { ok: false, status: 403, error: "Perusahaan pemilik akun tidak aktif." };
  }

  const mfaRequired = Boolean(
    userRow.mfa_enabled && userRow.mfa_secret && userRow.mfa_enrolled_at
  );
  if (mfaRequired) {
    const code = (params.code ?? "").trim();
    if (!code) {
      return {
        ok: true,
        mfaRequired: true,
        user: mapPortalUserRow(userRow, compRow),
        company: mapCompanyRow(compRow),
      };
    }
    const totpOk = verifyPortalTotpCode(String(userRow.mfa_secret), code);
    if (!totpOk) {
      const hashedCode = crypto.createHash("sha256").update(code).digest("hex");
      const backups = Array.isArray(userRow.mfa_backup_hashes)
        ? (userRow.mfa_backup_hashes as string[])
        : [];
      const backupIdx = backups.indexOf(hashedCode);
      if (backupIdx < 0) {
        return {
          ok: false,
          status: 401,
          error: "Kode Google Authenticator atau kode cadangan tidak valid.",
        };
      }
      const remaining = backups.filter((_, idx) => idx !== backupIdx);
      await client
        .from("portal_users")
        .update({ mfa_backup_hashes: remaining, updated_at: new Date().toISOString() })
        .eq("id", String(userRow.id));
    }
  }

  const nowIso = new Date().toISOString();
  await client
    .from("portal_users")
    .update({ last_login_at: nowIso })
    .eq("id", String(userRow.id));

  return {
    ok: true,
    mfaRequired: false,
    user: mapPortalUserRow({ ...userRow, last_login_at: nowIso }, compRow),
    company: mapCompanyRow(compRow),
  };
}

function mapCompanyRow(c: Record<string, unknown>): Company {
  return {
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
      ? (c.reminder_channels as ReminderChannel[])
      : ["EMAIL", "INAPP"],
    account_officer_id: (c.account_officer_id as string | null) ?? null,
    account_officer: null,
    status: (c.status as "aktif" | "nonaktif") ?? "aktif",
    updated_at: String(c.updated_at ?? new Date().toISOString()),
    version: Number(c.version ?? 1),
  };
}

function mapPortalUserRow(
  pu: Record<string, unknown>,
  ownCompany?: Record<string, unknown>
): PortalUser {
  const parentId =
    (pu.parent_company_id as string | null | undefined) ??
    (ownCompany?.parent_company_id as string | null | undefined) ??
    null;
  const accessScope =
    (pu.access_scope as PortalAccessScope | undefined) ??
    (parentId ? "perusahaan_saja" : "induk_dan_anak");
  return {
    id: String(pu.id),
    company_id: String(pu.company_id),
    parent_company_id: parentId,
    access_scope: accessScope,
    controlled_by_parent:
      typeof pu.controlled_by_parent === "boolean"
        ? pu.controlled_by_parent
        : Boolean(parentId),
    full_name: String(pu.full_name ?? pu.email ?? ""),
    email: String(pu.email ?? "").toLowerCase(),
    phone: (pu.phone as string | null) ?? null,
    role: (pu.role as PortalUser["role"]) ?? "company_staff",
    status: (pu.status as PortalUser["status"]) ?? "aktif",
    last_login_at: (pu.last_login_at as string | null) ?? null,
    mfa_enabled: Boolean(pu.mfa_enabled),
    created_at: String(pu.created_at ?? new Date().toISOString()),
    updated_at: String(pu.updated_at ?? new Date().toISOString()),
    version: Number(pu.version ?? 1),
  };
}

async function fetchAndBuildUnifiedSnapshot(params: {
  client: NonNullable<ReturnType<typeof getUnifiedSupabaseAdminClient>>;
  rawCompanies: Array<Record<string, unknown>>;
  accessibleIds: string[];
  notifUserId?: string;
}): Promise<LocalDatabaseSnapshot> {
  const { client, rawCompanies, accessibleIds, notifUserId } = params;
  const hasCompanies = accessibleIds.length > 0;

  const empty = Promise.resolve({ data: [] as Array<Record<string, unknown>>, error: null });

  const [typesRes, notifRes, usersRes, certsRes, docsRes, remRes, subsRes, ordersRes] =
    await Promise.all([
      client.from("certificate_types").select("*").eq("is_active", true),
      notifUserId
        ? client
            .from("notifications")
            .select("*")
            .eq("user_id", notifUserId)
            .order("created_at", { ascending: false })
            .limit(100)
        : client
            .from("notifications")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(100),
      hasCompanies
        ? client.from("portal_users").select("*").in("company_id", accessibleIds)
        : empty,
      hasCompanies
        ? client
            .from("certificates")
            .select("*")
            .in("company_id", accessibleIds)
            .is("deleted_at", null)
        : empty,
      hasCompanies
        ? client
            .from("certificate_documents")
            .select("*")
            .in("company_id", accessibleIds)
            .eq("visible_in_portal", true)
            .is("deleted_at", null)
        : empty,
      hasCompanies
        ? client
            .from("reminders")
            .select("*")
            .in("company_id", accessibleIds)
            .eq("status", "TERKIRIM")
        : empty,
      hasCompanies
        ? client.from("submissions").select("*").in("company_id", accessibleIds)
        : empty,
      hasCompanies
        ? client.from("orders").select("*").in("company_id", accessibleIds)
        : empty,
    ]);

  const orderRows = (ordersRes.data ?? []) as Array<Record<string, unknown>>;
  const orderIds = orderRows.map((o) => String(o.id));
  const [historyRes, ccrRes] = await Promise.all([
    orderIds.length > 0
      ? client
          .from("order_status_history")
          .select("*")
          .in("order_id", orderIds)
          .eq("visible_in_portal", true)
      : Promise.resolve({ data: [] }),
    hasCompanies
      ? client
          .from("company_change_requests")
          .select("*")
          .in("company_id", accessibleIds)
          .then(
            (res) => (res.error ? { data: [] } : res),
            () => ({ data: [] })
          )
      : Promise.resolve({ data: [] }),
  ]);

  const mappedCompanies = rawCompanies.map(mapCompanyRow);
  const compById = new Map(rawCompanies.map((c) => [String(c.id), c]));

  return {
    companies: mappedCompanies,
    users: ((usersRes.data ?? []) as Array<Record<string, unknown>>).map((u) =>
      mapPortalUserRow(u, compById.get(String(u.company_id)))
    ),
    certificateTypes: ((typesRes.data ?? []) as CertificateType[]).map((t) => ({
      ...t,
      required_documents: Array.isArray(t.required_documents) ? t.required_documents : [],
      submission_form_schema: t.submission_form_schema ?? {},
    })),
    certificates: (certsRes.data ?? []) as Certificate[],
    documents: (docsRes.data ?? []) as CertificateDocument[],
    reminders: (remRes.data ?? []) as PortalReminderLog[],
    submissions: ((subsRes.data ?? []) as Array<Record<string, unknown>>).map((s) => {
      const formData =
        s.form_data && typeof s.form_data === "object"
          ? (s.form_data as Record<string, string>)
          : {};
      return {
        id: String(s.id),
        number: (s.number as string | null) ?? null,
        company_id: String(s.company_id),
        certificate_type_id: String(s.certificate_type_id),
        type: s.type === "PERPANJANGAN" ? "PERPANJANGAN" : "BARU",
        renewal_of_certificate_id: (s.renewal_of_certificate_id as string | null) ?? null,
        status: s.status as Submission["status"],
        object_description: (s.object_description as string | null) ?? null,
        location: (s.location as string | null) ?? null,
        preferred_date: (s.preferred_date as string | null) ?? null,
        field_contact_name: (s.field_contact_name as string | null) ?? null,
        field_contact_phone: (s.field_contact_phone as string | null) ?? null,
        po_number: (s.po_number as string | null) ?? (formData.nomor_po || null),
        po_date: (s.po_date as string | null) ?? (formData.tanggal_po || null),
        po_notes: (s.po_notes as string | null) ?? null,
        form_data: formData,
        review_note: (s.review_note as string | null) ?? null,
        submitted_at: (s.submitted_at as string | null) ?? null,
        submitted_by:
          (s.submitted_by as string | null) ?? (s.submitted_by_name as string | null) ?? null,
        submitted_by_name: (s.submitted_by_name as string | null) ?? null,
        reviewed_at: (s.reviewed_at as string | null) ?? null,
        created_at: String(s.created_at ?? new Date().toISOString()),
        updated_at: String(s.updated_at ?? new Date().toISOString()),
        version: Number(s.version ?? 1),
      };
    }),
    orders: orderRows.map((o) => ({
      id: String(o.id),
      number: (o.number as string | null) ?? null,
      submission_id: String(o.submission_id),
      company_id: String(o.company_id),
      certificate_type_id: String(o.certificate_type_id),
      status: o.status as OrderStatus,
      po_number: (o.po_number as string | null) ?? null,
      po_date: (o.po_date as string | null) ?? null,
      po_amount: (o.po_amount as string | null) ?? null,
      po_status: (o.po_status as PoStatus | null) ?? undefined,
      po_verified_at: (o.po_verified_at as string | null) ?? null,
      po_verified_by: (o.po_verified_by as string | null) ?? null,
      po_notes: (o.po_notes as string | null) ?? null,
      po_document_id: (o.po_document_id as string | null) ?? null,
      assigned_surveyor_name:
        (o.assigned_surveyor_name as string | null) ??
        (o.assigned_surveyor_id ? "Inspektur Ditugaskan BKI" : null),
      account_officer_id: (o.account_officer_id as string | null) ?? null,
      scheduled_at: (o.scheduled_at as string | null) ?? null,
      resulting_certificate_id: (o.resulting_certificate_id as string | null) ?? null,
      completed_at: (o.completed_at as string | null) ?? null,
      created_at: String(o.created_at ?? new Date().toISOString()),
      updated_at: String(o.updated_at ?? new Date().toISOString()),
      version: Number(o.version ?? 1),
    })),
    orderHistory: (historyRes.data ?? []) as OrderStatusHistoryEntry[],
    notifications: (notifRes.data ?? []) as PortalNotification[],
    changeRequests: (ccrRes.data ?? []) as CompanyChangeRequest[],
    securityLogs: {},
    passwords: {},
    invitations: [],
  };
}

export async function loadUnifiedSupabaseSnapshotForUser(userId: string): Promise<{
  ok: true;
  snapshot: LocalDatabaseSnapshot;
  activeUserId: string;
} | { ok: false; status: number; error: string }> {
  const client = getUnifiedSupabaseAdminClient();
  if (!client) {
    return { ok: false, status: 503, error: "Supabase Service Role belum dikonfigurasi." };
  }

  const { data: myProfile, error: profErr } = await client
    .from("portal_users")
    .select("*")
    .eq("id", userId)
    .eq("status", "aktif")
    .maybeSingle();

  if (profErr || !myProfile) {
    return { ok: false, status: 401, error: "Sesi pengguna portal tidak aktif." };
  }

  const companyId = String(myProfile.company_id);
  const accessScope = (myProfile.access_scope as PortalAccessScope | undefined) ?? "induk_dan_anak";
  const includeChildren = accessScope !== "perusahaan_saja";

  const companiesRes = includeChildren
    ? await client
        .from("companies")
        .select("*")
        .or(`id.eq.${companyId},parent_company_id.eq.${companyId}`)
        .is("deleted_at", null)
    : await client.from("companies").select("*").eq("id", companyId).is("deleted_at", null);

  const rawCompanies = (companiesRes.data ?? []) as Array<Record<string, unknown>>;
  const accessibleIds = Array.from(
    new Set([companyId, ...rawCompanies.map((c) => String(c.id))])
  );

  const snapshot = await fetchAndBuildUnifiedSnapshot({
    client,
    rawCompanies,
    accessibleIds,
    notifUserId: String(myProfile.id),
  });

  return { ok: true, snapshot, activeUserId: String(myProfile.id) };
}

export async function loadUnifiedSupabaseSnapshotForDeveloper(devEmail?: string | null): Promise<{
  ok: true;
  snapshot: LocalDatabaseSnapshot;
  activeUserId: string;
} | { ok: false; status: number; error: string }> {
  const client = getUnifiedSupabaseAdminClient();
  if (!client) {
    return { ok: false, status: 503, error: "Supabase Service Role belum dikonfigurasi." };
  }

  const { data: compData } = await client
    .from("companies")
    .select("*")
    .is("deleted_at", null)
    .order("name", { ascending: true });

  const rawCompanies = (compData ?? []) as Array<Record<string, unknown>>;
  const accessibleIds = rawCompanies.map((c) => String(c.id));

  const snapshot = await fetchAndBuildUnifiedSnapshot({
    client,
    rawCompanies,
    accessibleIds,
  });

  const nowIso = new Date().toISOString();
  const primaryCompany =
    snapshot.companies.find((c) => !c.parent_company_id) ?? snapshot.companies[0];

  if (!primaryCompany) {
    snapshot.companies.push({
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
      pic_email: devEmail || "dev@bki-portal.id",
      pic_whatsapp: null,
      backup_pic_name: null,
      backup_pic_email: null,
      backup_pic_whatsapp: null,
      extra_reminder_emails: [],
      reminder_channels: ["EMAIL", "INAPP"],
      account_officer_id: null,
      account_officer: null,
      status: "aktif",
      updated_at: nowIso,
      version: 1,
    });
  }

  const devViewerId = "dev-portal-viewer";
  snapshot.users = [
    {
      id: devViewerId,
      company_id: primaryCompany?.id ?? "dev-bki-preview",
      parent_company_id: null,
      access_scope: "induk_dan_anak",
      controlled_by_parent: false,
      full_name: "Developer BKI",
      email: (devEmail || "dev@bki-portal.id").toLowerCase(),
      phone: null,
      role: "company_admin",
      status: "aktif",
      last_login_at: nowIso,
      mfa_enabled: false,
      created_at: nowIso,
      updated_at: nowIso,
      version: 1,
    },
    ...snapshot.users,
  ];

  return { ok: true, snapshot, activeUserId: devViewerId };
}

import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireDevApiSession } from "@/lib/dev-session-server";
import { hydrateDevRuntimeConfigFromSupabase } from "@/lib/runtime-config";
import {
  getUnifiedSupabaseAdminClient,
  hashPortalPassword,
} from "@/lib/supabase-portal-server";
import { fetchDatabaseSnapshotFromBridge } from "@/lib/sync-bridge-server";

export async function GET() {
  const auth = await requireDevApiSession();
  if (!auth.ok) return auth.response;
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);

  const client = getUnifiedSupabaseAdminClient();
  if (client) {
    const [usersRes, compsRes] = await Promise.all([
      client
        .from("portal_users")
        .select(
          "id, company_id, parent_company_id, access_scope, controlled_by_parent, full_name, email, phone, role, status, mfa_enabled, last_login_at, created_at, updated_at, version"
        )
        .order("created_at", { ascending: false }),
      client
        .from("companies")
        .select("id, code, name, parent_company_id, status")
        .is("deleted_at", null)
        .order("name", { ascending: true }),
    ]);

    if (!usersRes.error && !compsRes.error) {
      return NextResponse.json(
        {
          ok: true,
          writable: true,
          source: "supabase",
          accounts: usersRes.data ?? [],
          companies: compsRes.data ?? [],
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }
  }

  const bridge = await fetchDatabaseSnapshotFromBridge();
  if (bridge.ok) {
    return NextResponse.json(
      {
        ok: true,
        writable: false,
        source: "bridge",
        accounts: bridge.snapshot.users,
        companies: bridge.snapshot.companies.map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          parent_company_id: c.parent_company_id ?? null,
          status: c.status,
        })),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      writable: false,
      source: "none",
      accounts: [],
      companies: [],
      note: "Hubungkan Supabase Service Role Key atau Bridge Web Database untuk mengelola akun portal.",
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(request: Request) {
  const auth = await requireDevApiSession();
  if (!auth.ok) return auth.response;
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);

  const client = getUnifiedSupabaseAdminClient();
  if (!client) {
    return NextResponse.json(
      { error: "Operasi tulis akun memerlukan SUPABASE_SERVICE_ROLE_KEY terpadu." },
      { status: 400 }
    );
  }

  const body = await request.json().catch(() => null);
  const fullName = typeof body?.full_name === "string" ? body.full_name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const phone = typeof body?.phone === "string" ? body.phone.trim() || null : null;
  const companyId = typeof body?.company_id === "string" ? body.company_id.trim() : "";
  const role =
    body?.role === "company_admin" ||
    body?.role === "company_staff" ||
    body?.role === "company_viewer"
      ? body.role
      : "company_staff";
  const password = typeof body?.password === "string" ? body.password : "";

  if (!fullName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !companyId) {
    return NextResponse.json(
      { error: "Nama lengkap, email valid, dan perusahaan wajib diisi." },
      { status: 400 }
    );
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: "Kata sandi akun baru minimal 6 karakter." },
      { status: 400 }
    );
  }

  const { data: comp } = await client
    .from("companies")
    .select("id, parent_company_id")
    .eq("id", companyId)
    .maybeSingle();

  const parentId = (comp?.parent_company_id as string | null) ?? null;
  const accessScope =
    body?.access_scope === "perusahaan_saja" || body?.access_scope === "induk_dan_anak"
      ? body.access_scope
      : parentId
        ? "perusahaan_saja"
        : "induk_dan_anak";

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const { data: inserted, error } = await client
    .from("portal_users")
    .insert({
      id,
      company_id: companyId,
      parent_company_id: parentId,
      access_scope: accessScope,
      controlled_by_parent: Boolean(parentId),
      full_name: fullName,
      email,
      phone,
      role,
      status: "aktif",
      mfa_enabled: false,
      password_hash: hashPortalPassword(password),
      created_at: now,
      updated_at: now,
      version: 1,
    })
    .select(
      "id, company_id, parent_company_id, access_scope, controlled_by_parent, full_name, email, phone, role, status, mfa_enabled, last_login_at, created_at, updated_at, version"
    )
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, account: inserted }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireDevApiSession();
  if (!auth.ok) return auth.response;
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);

  const client = getUnifiedSupabaseAdminClient();
  if (!client) {
    return NextResponse.json(
      { error: "Operasi edit akun memerlukan SUPABASE_SERVICE_ROLE_KEY terpadu." },
      { status: 400 }
    );
  }

  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  if (!id) {
    return NextResponse.json({ error: "ID akun wajib disertakan." }, { status: 400 });
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (typeof body.full_name === "string" && body.full_name.trim()) {
    updates.full_name = body.full_name.trim();
  }
  if (typeof body.email === "string" && body.email.trim()) {
    const email = body.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Format email tidak valid." }, { status: 400 });
    }
    updates.email = email;
  }
  if (body.phone !== undefined) {
    updates.phone = typeof body.phone === "string" ? body.phone.trim() || null : null;
  }
  if (
    body.role === "company_admin" ||
    body.role === "company_staff" ||
    body.role === "company_viewer"
  ) {
    updates.role = body.role;
  }
  if (body.status === "aktif" || body.status === "nonaktif" || body.status === "diundang") {
    updates.status = body.status;
  }
  if (body.access_scope === "induk_dan_anak" || body.access_scope === "perusahaan_saja") {
    updates.access_scope = body.access_scope;
  }
  if (typeof body.new_password === "string" && body.new_password.length > 0) {
    if (body.new_password.length < 6) {
      return NextResponse.json(
        { error: "Kata sandi baru minimal 6 karakter." },
        { status: 400 }
      );
    }
    updates.password_hash = hashPortalPassword(body.new_password);
  }
  if (body.reset_mfa === true) {
    updates.mfa_enabled = false;
    updates.mfa_secret = null;
    updates.mfa_enrolled_at = null;
    updates.mfa_backup_hashes = [];
  }

  const { data: updated, error } = await client
    .from("portal_users")
    .update(updates)
    .eq("id", id)
    .select(
      "id, company_id, parent_company_id, access_scope, controlled_by_parent, full_name, email, phone, role, status, mfa_enabled, last_login_at, created_at, updated_at, version"
    )
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, account: updated });
}

export async function DELETE(request: Request) {
  const auth = await requireDevApiSession();
  if (!auth.ok) return auth.response;
  await hydrateDevRuntimeConfigFromSupabase().catch(() => null);

  const client = getUnifiedSupabaseAdminClient();
  if (!client) {
    return NextResponse.json(
      { error: "Operasi hapus akun memerlukan SUPABASE_SERVICE_ROLE_KEY terpadu." },
      { status: 400 }
    );
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id")?.trim() ?? "";
  if (!id) {
    return NextResponse.json({ error: "ID akun wajib disertakan." }, { status: 400 });
  }

  const { error } = await client.from("portal_users").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

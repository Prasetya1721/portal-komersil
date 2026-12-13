-- Jalur Permintaan (Submission) -> Purchase Order (PO / Order) -> Sertifikat

do $$
begin
  if not exists (select 1 from pg_type where typname = 'po_status') then
    create type po_status as enum ('MENUNGGU_PO', 'PO_DIUNGGAH', 'PO_TERVERIFIKASI');
  end if;
end $$;

alter table public.submissions
  add column if not exists po_number text,
  add column if not exists po_date date;

alter table public.orders
  add column if not exists po_number text,
  add column if not exists po_date date,
  add column if not exists po_status po_status not null default 'MENUNGGU_PO',
  add column if not exists po_document_id uuid references public.certificate_documents(id);

-- Izinkan portal mengunggah dokumen PO ke order miliknya atau anak perusahaannya
drop policy if exists doc_portal_upload on public.certificate_documents;
create policy doc_portal_upload on public.certificate_documents for insert to authenticated
  with check (
    company_id = any(app.my_accessible_company_ids())
    and uploaded_side = 'PORTAL'
    and category = 'DIUNGGAH_CUSTOMER'
    and visible_in_portal
    and app.my_portal_role() in ('company_admin','company_staff')
    and (
      (submission_id is not null and exists (
        select 1 from public.submissions s
        where s.id = submission_id
          and s.company_id = any(app.my_accessible_company_ids())
          and s.status in ('DRAF','PERLU_PERBAIKAN')
      ))
      or
      (order_id is not null and exists (
        select 1 from public.orders o
        where o.id = order_id
          and o.company_id = any(app.my_accessible_company_ids())
          and o.status not in ('SELESAI','DIBATALKAN')
      ))
    )
  );

-- RPC portal untuk mengirim/memperbarui PO pada Order berjalan & mencatat riwayat order
create or replace function public.portal_submit_order_po(
  p_order_id uuid,
  p_po_number text,
  p_po_date date default null,
  p_po_document_id uuid default null,
  p_note text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders;
begin
  if app.my_portal_role() not in ('company_admin','company_staff') then
    raise exception 'AKSES_DITOLAK_UNTUK_PO';
  end if;

  select * into v_order
    from public.orders
   where id = p_order_id
     and company_id = any(app.my_accessible_company_ids())
     and status not in ('SELESAI','DIBATALKAN');

  if not found then
    raise exception 'ORDER_TIDAK_DAPAT_DIPERBARUI';
  end if;

  update public.orders
     set po_number = nullif(trim(p_po_number), ''),
         po_date = coalesce(p_po_date, current_date),
         po_status = 'PO_DIUNGGAH',
         po_document_id = coalesce(p_po_document_id, po_document_id),
         updated_at = now(),
         version = version + 1
   where id = p_order_id;

  insert into public.order_status_history(order_id, from_status, to_status, note, visible_in_portal, changed_by)
  values (
    p_order_id,
    v_order.status,
    v_order.status,
    coalesce(nullif(trim(p_note), ''), 'Dokumen / Nomor PO ' || trim(p_po_number) || ' dikirim oleh portal customer.'),
    true,
    auth.uid()
  );
end $$;

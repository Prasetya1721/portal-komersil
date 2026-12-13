-- Dukungan Sub Perusahaan / Anak Perusahaan:
-- Setiap perusahaan memiliki sertifikat sendiri, sedangkan perusahaan induk dapat melihat
-- seluruh data perusahaan anak yang berada di bawahnya.

alter table public.companies
  add column if not exists parent_company_id uuid references public.companies(id);

create index if not exists companies_parent_idx
  on public.companies(parent_company_id)
  where deleted_at is null;

-- Daftar company_id yang dapat diakses pengguna portal:
-- Jika perusahaan induk -> id sendiri + seluruh anak perusahaan aktif.
-- Jika anak perusahaan -> hanya id sendiri.
create or replace function app.my_accessible_company_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(
    array(
      select app.my_company_id()
      union
      select c.id
      from public.companies c
      where c.parent_company_id = app.my_company_id()
        and c.deleted_at is null
    ),
    '{}'::uuid[]
  )
$$;

-- Perbarui policy baca portal agar induk dapat melihat anak perusahaannya,
-- sementara anak perusahaan tetap terisolasi hanya pada company_id miliknya.
drop policy if exists co_portal_read on public.companies;
create policy co_portal_read on public.companies for select to authenticated
  using (id = any(app.my_accessible_company_ids()) and deleted_at is null);

drop policy if exists pu_portal_read on public.portal_users;
create policy pu_portal_read on public.portal_users for select to authenticated
  using (company_id = any(app.my_accessible_company_ids()));

drop policy if exists cert_portal_read on public.certificates;
create policy cert_portal_read on public.certificates for select to authenticated
  using (company_id = any(app.my_accessible_company_ids()) and deleted_at is null);

drop policy if exists doc_portal_read on public.certificate_documents;
create policy doc_portal_read on public.certificate_documents for select to authenticated
  using (company_id = any(app.my_accessible_company_ids()) and visible_in_portal and deleted_at is null);

drop policy if exists doc_portal_upload on public.certificate_documents;
create policy doc_portal_upload on public.certificate_documents for insert to authenticated
  with check (
    company_id = any(app.my_accessible_company_ids())
    and uploaded_side = 'PORTAL'
    and category = 'DIUNGGAH_CUSTOMER'
    and visible_in_portal
    and submission_id is not null
    and app.my_portal_role() in ('company_admin','company_staff')
    and exists (
      select 1 from public.submissions s
      where s.id = submission_id
        and s.company_id = any(app.my_accessible_company_ids())
        and s.status in ('DRAF','PERLU_PERBAIKAN')
    )
  );

drop policy if exists rem_portal_read on public.reminders;
create policy rem_portal_read on public.reminders for select to authenticated
  using (company_id = any(app.my_accessible_company_ids()) and status = 'TERKIRIM');

drop policy if exists sub_portal_read on public.submissions;
create policy sub_portal_read on public.submissions for select to authenticated
  using (company_id = any(app.my_accessible_company_ids()));

drop policy if exists sub_portal_insert on public.submissions;
create policy sub_portal_insert on public.submissions for insert to authenticated
  with check (
    company_id = any(app.my_accessible_company_ids())
    and status = 'DRAF'
    and app.my_portal_role() in ('company_admin','company_staff')
  );

drop policy if exists sub_portal_update on public.submissions;
create policy sub_portal_update on public.submissions for update to authenticated
  using (
    company_id = any(app.my_accessible_company_ids())
    and status in ('DRAF','PERLU_PERBAIKAN')
    and app.my_portal_role() in ('company_admin','company_staff')
  )
  with check (
    company_id = any(app.my_accessible_company_ids())
    and status in ('DRAF','PERLU_PERBAIKAN')
  );

drop policy if exists ord_portal_read on public.orders;
create policy ord_portal_read on public.orders for select to authenticated
  using (company_id = any(app.my_accessible_company_ids()));

drop policy if exists osh_portal on public.order_status_history;
create policy osh_portal on public.order_status_history for select to authenticated
  using (
    visible_in_portal
    and exists (
      select 1 from public.orders o
      where o.id = order_id
        and o.company_id = any(app.my_accessible_company_ids())
    )
  );

drop policy if exists ccr_portal_read on public.company_change_requests;
create policy ccr_portal_read on public.company_change_requests for select to authenticated
  using (company_id = any(app.my_accessible_company_ids()));

create or replace function public.portal_submit_submission(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update submissions set status = 'DIKIRIM', submitted_at = now(), submitted_by = auth.uid()
   where id = p_id and company_id = any(app.my_accessible_company_ids())
     and status in ('DRAF','PERLU_PERBAIKAN')
     and app.my_portal_role() in ('company_admin','company_staff');
  if not found then raise exception 'SUBMISSION_TIDAK_DAPAT_DIKIRIM'; end if;
end $$;

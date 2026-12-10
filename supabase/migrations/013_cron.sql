-- 00:05 WIB (17:05 UTC hari sebelumnya): hitung ulang status seluruh sertifikat
select cron.schedule('cert-refresh-status', '5 17 * * *', $$ select app.refresh_cert_statuses() $$);

-- Setiap 5 menit: reminder dalam aplikasi menjadi notifikasi
select cron.schedule('reminder-inapp', '*/5 * * * *', $$ select app.dispatch_inapp_reminders() $$);

-- Setiap 10 menit: panggil Edge Function pengirim email/WhatsApp (menggunakan pg_net)
select cron.schedule('reminder-dispatch', '*/10 * * * *', $$
  select net.http_post(
    url     := current_setting('app.settings.dispatch_url'),
    headers := jsonb_build_object('Authorization', 'Bearer ' || current_setting('app.settings.dispatch_key'))
  ) $$);

-- Mingguan (Senin 01:00 WIB): rencanakan ulang reminder yang hilang (pengaman)
select cron.schedule('reminder-replan', '0 18 * * 0', $$
  select app.plan_reminders(id) from public.certificates
   where deleted_at is null and status in ('AKTIF','AKAN_JATUH_TEMPO','KEDALUWARSA') $$);

-- Harian 08:00 WIB: eskalasi internal untuk sertifikat <= 30 hari tanpa follow-up
select cron.schedule('escalate-30d', '0 1 * * *', $$
  select app.notify_staff_admins('SISTEM', 'Perlu tindak lanjut perpanjangan',
         'Sertifikat jatuh tempo ≤ 30 hari belum ditindaklanjuti: ' || count(*), '/follow-up', null, null)
    from app.escalation_candidates(30) having count(*) > 0 $$);

-- Bulanan: arsipkan audit log > 24 bulan (opsional)
-- select cron.schedule('audit-archive', '0 19 1 * *', $$ ... $$);

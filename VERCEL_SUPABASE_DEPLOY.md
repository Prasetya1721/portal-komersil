# Panduan Deploy Vercel + 1 Supabase Terpadu (Portal Perusahaan + Portal Database BKI)

Dokumen ini menjelaskan cara men-deploy **Portal Perusahaan (`portal-komersil`)** di **Vercel** agar berjalan bersih **tanpa data dummy / tanpa akun dummy** dan berbagi **1 database Supabase yang sama** dengan **Portal Database (`database-bki`)**.

---

## 1. Siapkan 1 Database Supabase Terpadu (Tanpa Data Dummy)

1. Gunakan **1 project Supabase** yang sama antara **Portal Database (`database-bki`)** dan **Portal Perusahaan**.
2. Buka **Supabase Dashboard → SQL Editor → New Query**, jalankan skema bersih:
   - Jalankan [`supabase/unified-schema.sql`](./supabase/unified-schema.sql) *(berisi seluruh tabel bersama: `companies`, `portal_users`, `staff_profiles`, `certificates`, `certificate_documents`, `submissions`, `orders`, `order_status_history`, `notifications`, `reminders`, `company_change_requests`, `dev_portal_config`, `portal_runtime_config`, `app_settings`, `audit_logs` beserta publikasi Realtime — **tanpa data dummy**).*
   - Jika database sudah berjalan sebelumnya dan hanya ingin menambah tabel konfigurasi Vercel portal, cukup jalankan [`supabase/migrations/017_unified_vercel_supabase.sql`](./supabase/migrations/017_unified_vercel_supabase.sql).
3. Catat dari **Project Settings → API**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`

---

## 2. Environment Variables di Vercel (Portal Perusahaan)

Buka Project **Portal Perusahaan** di Vercel → **Settings → Environment Variables**, lalu isi:

```env
# 1. Bridge API ke Portal Database (disarankan aktif bersamaan dengan Supabase terpadu)
BKI_DATABASE_API_URL=https://database-bki.vercel.app
BKI_SYNC_SECRET=<samakan_dengan_shared_sync_secret_di_dev_database_bki>

# 2. Supabase Terpadu (1 project yang SAMA dengan database-bki)
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...

# 3. Akun Developer Khusus untuk Mengatur Web & API (Akses Tersembunyi / Stealth Gate)
DEV_ROUTE_SLUG=/ops-bki-sys-ganti-rahasia-anda
DEV_ACCESS_USER=dev@bki-portal.id
DEV_ACCESS_PASSWORD=<password_kuat_minimal_12_karakter>
DEV_ACCESS_KEY=<kunci_akses_privat_developer>
DEV_ACCESS_SECRET=<string_acak_minimal_32_karakter>

# 4. URL & Zona Waktu Portal
NEXT_PUBLIC_APP_URL=https://portal-perusahaan-anda.vercel.app
NEXT_PUBLIC_TIMEZONE=Asia/Pontianak
```

> [!IMPORTANT]
> - Seluruh akun dummy dan data dummy telah dikosongkan. Customer hanya bisa masuk menggunakan akun resmi yang dibuat/diundang di tabel `portal_users` melalui Portal Database (`/dev` atau admin perusahaan).
> - **Keamanan Stealth Dev:** Tautan konsol developer tidak ditampilkan di halaman publik (`/login` maupun `/pemeliharaan`). Akses langsung ke `/dev`, `/dev/login`, atau `/api/dev/*` tanpa sesi/gerbang rahasia akan membalas **404 Not Found**.
> - **Default lokal** *(bila env Vercel belum disetel)*: Stealth Path `/ops-bki-sys-7q9x` · User `dev@bki-portal.id` · Password `BkiDev!9xQ#2026Portal$` · Access Key `BKI-OPS-7Q9X-4M2K`. **Wajib ganti seluruhnya lewat Vercel Environment Variables** sebelum dipakai produksi.

---

## 3. Pengaturan Web & API oleh Developer (Akses Tersembunyi)

1. Buka jalur rahasia **`https://portal-perusahaan-anda.vercel.app/<DEV_ROUTE_SLUG>`** (default `/ops-bki-sys-7q9x`) untuk membuka gerbang privat developer (memasang cookie `HttpOnly; SameSite=Strict` berdurasi 15 menit lalu mengarahkan ke form login privat), kemudian masuk memakai **`DEV_ACCESS_USER`**, **`DEV_ACCESS_PASSWORD`**, dan **`DEV_ACCESS_KEY`**.
2. Di Konsol Developer (`/dev`), Developer dapat mengatur:
   - **Sumber Data & API (Tab `Koneksi Database`):**
     - **Otomatis / Bridge:** terhubung realtime via Webhook + SSE + Snapshot ke `BKI_DATABASE_API_URL` (`database-bki.vercel.app`), lengkap dengan autentikasi MFA TOTP, monitor akun online, unggah/unduh dokumen fisik, dan alur Permintaan → PO → Order → Sertifikat.
     - **Supabase Terpadu Langsung:** membaca/mengautentikasi langsung terhadap tabel `portal_users`, `companies`, `certificates`, `submissions`, `orders` di project Supabase yang sama.
     - **Uji Koneksi Bridge API** dan **Uji Kesehatan Supabase** tersedia langsung dalam 1 klik.
   - **Pemeliharaan Web & Banner (Tab `Pengaturan Web`):**
     - Mengaktifkan/menonaktifkan *Maintenance Mode*, mengubah pesan pemeliharaan, memasang banner pengumuman global, serta mengatur idle timeout sesi.
     - Semua perubahan di `/dev` pada Vercel otomatis disimpan ke tabel `portal_runtime_config` di Supabase terpadu sehingga konsisten di seluruh serverless instance Vercel.
3. Di sisi **Portal Database (`database-bki`) → `/dev`**, pastikan **Portal Base URL** dan **CORS Allowed Origins** mencakup URL Vercel Portal Perusahaan Anda agar webhook & SSE berjalan dua arah secara realtime.

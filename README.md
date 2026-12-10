# CertTrack Portal — BKI Cabang Komersil Pontianak

Portal web customer perusahaan untuk memantau seluruh sertifikat **BKI Komersil Pontianak** secara realtime, menerima peringatan jatuh tempo, mengunduh dokumen resmi melalui *signed URL*, serta mengajukan sertifikasi baru atau perpanjangan (*Submission* & *My Order*).

> **Cakupan:** Melayani sertifikasi komersil perusahaan (K3, Penangkal Petir, Bejana Tekan & Tangki Timbun, Instalasi Listrik Industri, Pesawat Angkat & Angkut, dsb.). **Bukan** portal BKI Kelas.

## Fitur Utama (PRD-2 P0 & P1)

- **Autentikasi & Keamanan (P0):** Login undangan sekali pakai (masa berlaku 7 hari), lupa/atur ulang kata sandi, penguncian 15 menit setelah percobaan gagal berulang, sesi otomatis berakhir setelah 30 menit tidak aktif, MFA TOTP opsional, serta gerbang kata sandi portal opsional (`PORTAL_ACCESS_PASSWORD`).
- **Dashboard (P0):** 4 kartu KPI interaktif, daftar **Perlu Perhatian** dengan penghitung mundur WIB & tombol *Ajukan Perpanjangan*, grafik jatuh tempo 12 bulan ke depan beserta tabel alternatif aksesibel, ringkasan order berjalan, dan notifikasi terbaru.
- **My Company (P0):** Profil perusahaan, kontak Account Officer BKI, perubahan kontak PIC dengan verifikasi OTP 6 digit, usulan perubahan data legal, preferensi reminder (Email, WhatsApp, In-App + maks. 5 email tambahan), dan pengelolaan pengguna perusahaan (`Admin Perusahaan`, `Staf`, `Viewer`).
- **My Sertifikat (P0):** Pencarian, filter multi-kriteria, pengurutan default jatuh tempo terdekat, paginasi, ekspor Excel (CSV) & PDF A4 resmi, halaman detail (Data, Dokumen, Timeline, rantai perpanjangan sertifikat lama/pengganti).
- **My Dokumen (P0):** Pusat dokumen `visible_in_portal = true` dan lampiran customer, pratinjau PDF di browser, dan unduhan via *signed URL* ≤ 5 menit.
- **Notifikasi & Realtime (P0):** Lonceng unread realtime, indikator koneksi (`Live` / `Menyambung ulang…` / `Offline`), perlindungan formulir dari penimpaan data eksternal, dan *Simulasi Realtime Staf BKI* pada mode pratinjau lokal.
- **Submission 4 Langkah (P1):** Diawali pemilihan **Jenis Sertifikasi** → Formulir Teknis Dinamis → Unggah Dokumen Wajib (PDF/JPG/PNG ≤ 20 MB) → Tinjau & Kirim, simpan draf otomatis, serta alur *Perlu Perbaikan* tanpa membuat pengajuan baru.
- **My Order (P1):** Pelacakan 5 tahap order (*Diterima → Penjadwalan → Pemeriksaan → Penerbitan → Selesai*), jadwal inspektur, dan penerbitan sertifikat pengganti otomatis.

## Menjalankan Lokal

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`.

### Mode Pratinjau Interaktif (Tanpa Supabase)
Jika `NEXT_PUBLIC_SUPABASE_URL` belum diisi, portal berjalan dalam mode interaktif multi-perusahaan penuh (tersimpan di browser + sinkronisasi realtime lintas tab via `BroadcastChannel`):
- **Admin Perusahaan:** `admin@sawitborneo.co.id` / `BkiPortal#2026!`
- **Staf:** `staf@sawitborneo.co.id` / `BkiPortal#2026!`
- **Viewer:** `viewer@sawitborneo.co.id` / `BkiPortal#2026!`
- **Perusahaan B (Uji Isolasi Tenant):** `admin@khatulistiwaenergi.co.id` / `BkiPortal#2026!`

### Mode Produksi / Supabase
Salin `.env.example` menjadi `.env.local`, jalankan migrasi SQL dari `database.md`, lalu isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

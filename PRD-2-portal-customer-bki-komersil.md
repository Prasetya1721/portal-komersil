# PRD 2 — Portal Customer Pemantauan Sertifikat (BKI Komersil Pontianak)

| | |
|---|---|
| **Nama kode produk** | CertTrack Portal |
| **Pengguna** | Perusahaan customer BKI Komersil Pontianak |
| **Pasangan dokumen** | `PRD-1-database-sertifikat-bki-komersil.md` (Database Internal) |
| **Versi / Status** | v1.0 — Draft untuk review |
| **Zona waktu** | Asia/Pontianak (WIB, UTC+7) |
| **Bahasa antarmuka** | Bahasa Indonesia |

---

## 0. Penekanan Scope (WAJIB DIBACA)

> **Portal ini melayani customer BKI Komersil Pontianak. BUKAN portal BKI Kelas (Klasifikasi).**

- Customer melihat **sertifikat komersil** milik perusahaannya (contoh jenis: K3, penangkal petir, dan jenis lain sesuai master data BKI).
- Portal **tidak berhubungan dengan kapal**. Sertifikat dikelompokkan per **perusahaan dan jenis sertifikasi**.
- Tidak ada menu, label, atau istilah klas/klasifikasi kapal.
- Alur pengajuan dimulai dengan **memilih jenis sertifikasi**, bukan memilih kapal.

---

## 1. Ringkasan

Portal web bagi perusahaan customer untuk **memantau seluruh sertifikat BKI Komersil mereka secara realtime**, menerima peringatan jatuh tempo, mengunduh dokumen, dan mengajukan permohonan baru atau perpanjangan. Data bersumber dari aplikasi internal (PRD 1) melalui backend bersama; setiap perubahan oleh staf BKI langsung terlihat di portal.

## 2. Masalah yang Diselesaikan

- Customer tidak tahu pasti kapan sertifikatnya jatuh tempo dan harus menghubungi BKI satu per satu.
- Dokumen sertifikat hilang atau sulit dicari.
- Pengajuan perpanjangan lewat WhatsApp/email tidak terlacak statusnya.

## 3. Tujuan & Metrik

| Tujuan | Metrik | Target |
|---|---|---|
| Customer memantau mandiri | Perusahaan aktif yang login ≥ 1× per kuartal | ≥ 70% |
| Sertifikat tidak terlewat | Reminder dibuka/dibaca sebelum jatuh tempo | ≥ 80% |
| Pengajuan perpanjangan lewat portal | Proporsi perpanjangan via portal | ≥ 50% setelah 6 bulan |
| Data selalu mutakhir | Latensi perubahan dari internal ke portal | < 3 detik (p95) |
| Kemudahan | Skor kepuasan pengguna (CSAT) | ≥ 4,2 / 5 |

**Non-goals v1:** pembayaran online, tanda tangan digital, aplikasi native, chat langsung.

## 4. Peran Pengguna Portal

| Peran | Hak akses |
|---|---|
| **Admin Perusahaan** | Semua fitur; kelola pengguna perusahaan; ubah data My Company; buat submission |
| **Staf** | Lihat sertifikat/dokumen/order; buat submission; tanpa kelola pengguna |
| **Viewer** | Hanya lihat |

- Akun **dibuat melalui undangan** dari staf BKI (PRD 1) ke email PIC; tidak ada registrasi publik.
- Satu pengguna hanya terikat pada **satu perusahaan** (v1).

## 5. Struktur Navigasi

1. **Dashboard**
2. **My Company**
3. **My Sertifikat**
4. **My Dokumen**
5. **Submission**
6. **My Order**
7. **Notifikasi** (ikon lonceng) · **Profil & Keamanan** (menu pengguna)

Prioritas: **P0** = rilis pertama (Dashboard, My Company, My Sertifikat, My Dokumen, Notifikasi). **P1** = Submission dan My Order.

## 6. Kebutuhan Fungsional

### 6.1 Autentikasi & Onboarding (P0)
- Undangan email dengan tautan sekali pakai (kedaluwarsa 7 hari) → atur kata sandi → verifikasi email.
- Login email + kata sandi; lupa kata sandi; **MFA opsional** untuk Admin Perusahaan.
- Sesi otomatis berakhir setelah 30 menit tidak aktif.
- Percobaan login gagal berulang → penguncian sementara 15 menit.

### 6.2 Dashboard (P0)
- Kartu: **Total Sertifikat Aktif · Akan Jatuh Tempo · Kedaluwarsa · Dalam Perpanjangan**.
- Bagian **"Perlu Perhatian"**: daftar sertifikat jatuh tempo ≤ 90 hari dan yang sudah kedaluwarsa, dengan penghitung mundur hari dan tombol **Ajukan Perpanjangan** (P1).
- **Timeline jatuh tempo** 12 bulan ke depan.
- Ringkasan order berjalan (P1) dan notifikasi terbaru.
- Warna status konsisten: hijau (Aktif), kuning (Akan Jatuh Tempo), merah (Kedaluwarsa), biru (Dalam Perpanjangan), abu (Diperpanjang/Dicabut) — selalu disertai teks/ikon, tidak hanya warna.

### 6.3 My Company (P0)
- Menampilkan profil perusahaan: nama, alamat, bidang usaha, PIC, PIC cadangan, Account Officer BKI beserta kontaknya.
- Admin Perusahaan dapat **mengusulkan perubahan** data (kontak PIC, alamat); perubahan yang memengaruhi reminder (email/WhatsApp PIC) berlaku langsung setelah verifikasi OTP, sedangkan data legal (nama, NPWP) menunggu persetujuan staf BKI.
- **Preferensi reminder:** pilih kanal (email, WhatsApp, in-app) dan penerima tambahan (maks. 5 email).
- Kelola pengguna perusahaan: undang, ubah peran, nonaktifkan (Admin Perusahaan).

### 6.4 My Sertifikat (P0) — inti portal
- **Daftar** dengan kolom: jenis sertifikasi, nomor, objek/lokasi, tanggal terbit, berlaku sampai, **sisa hari**, status.
- **Filter & cari:** jenis, status, rentang tanggal, nomor sertifikat. **Urutkan** default: jatuh tempo terdekat.
- **Detail sertifikat:**
  - Data lengkap + status + penghitung mundur.
  - Dokumen terkait (unduh/pratinjau).
  - **Timeline:** terbit → reminder terkirim → pengajuan perpanjangan → sertifikat baru.
  - Tautan ke sertifikat sebelumnya/pengganti.
  - Tombol **Ajukan Perpanjangan** (P1) yang membuka Submission dengan data terisi otomatis.
- **Ekspor** daftar ke Excel/PDF.
- Catatan internal BKI (`notes_internal`) **tidak pernah** ditampilkan.
- Sertifikat berstatus *Dicabut* tetap tampil sebagai riwayat dengan label jelas.

### 6.5 My Dokumen (P0)
- Pusat seluruh dokumen yang ditandai **Tampilkan di Portal** oleh staf BKI: sertifikat final, laporan pemeriksaan, dokumen pendukung.
- Filter per jenis sertifikasi, kategori, tanggal; pencarian nama file.
- Unduh via *signed URL* berumur pendek; pratinjau PDF di browser.
- Dokumen yang diunggah customer lewat Submission juga muncul di sini (kategori "Diunggah Customer").

### 6.6 Notifikasi (P0)
- Lonceng dengan jumlah belum dibaca, diperbarui realtime.
- Jenis: reminder jatuh tempo, sertifikat baru/diperbarui, dokumen baru, perubahan status submission/order, pesan dari BKI.
- Tandai dibaca; tandai semua dibaca; tautan langsung ke objek terkait.
- Notifikasi di portal selalu aktif; email/WhatsApp mengikuti preferensi (6.3).

### 6.7 Submission (P1)
Alur pengajuan **dimulai dari memilih jenis sertifikasi**, bukan kapal:

1. **Pilih jenis sertifikasi** (kartu/daftar dari master data aktif).
2. **Pilih tipe:** Pengajuan Baru atau Perpanjangan (jika dari sertifikat, otomatis terisi dan terkunci).
3. **Isi formulir dinamis** sesuai jenis: objek/instalasi yang disertifikasi, lokasi, kontak lapangan, jadwal yang diinginkan, catatan.
4. **Unggah dokumen wajib** (daftar dari `required_documents` jenis tersebut; validasi tipe dan ukuran, maks. 20 MB/file).
5. **Tinjau & kirim** → nomor Submission dibuat (mis. `SUB-2026-000123`).
- Simpan **draf** otomatis; lanjutkan nanti.
- Status: *Draf → Dikirim → Sedang Ditinjau → Perlu Perbaikan → Diterima (menjadi Order) / Ditolak*.
- Bila **Perlu Perbaikan**, customer melihat catatan staf dan dapat mengunggah ulang tanpa membuat Submission baru.

### 6.8 My Order (P1)
- Daftar dan detail order hasil Submission yang diterima.
- Status: *Diterima → Penjadwalan → Pemeriksaan/Inspeksi → Penerbitan Sertifikat → Selesai*; setiap perubahan status oleh staf BKI tampil realtime beserta riwayat waktunya.
- Jadwal kunjungan, nama petugas, dan kontak Account Officer.
- Pada status *Selesai*, sertifikat baru otomatis muncul di My Sertifikat dan sertifikat lama berubah menjadi *Diperpanjang*.

## 7. Integrasi Realtime dengan Aplikasi Internal

Portal dan aplikasi internal (PRD 1) adalah **dua aplikasi terpisah dengan satu backend bersama**. Skema data mengikuti **PRD 1 bagian 7** (kontrak bersama).

| Arah | Pemicu | Efek di portal / internal |
|---|---|---|
| Internal → Portal | Staf menambah/mengubah sertifikat | Daftar, kartu dashboard, dan detail di portal diperbarui tanpa muat ulang |
| Internal → Portal | Status berubah otomatis (job harian) | Warna/label status dan penghitung hari berubah; notifikasi dibuat |
| Internal → Portal | Reminder terkirim | Entri di timeline sertifikat + notifikasi in-app |
| Internal → Portal | Dokumen diunggah dengan "Tampilkan di Portal" | Muncul di My Dokumen dan detail sertifikat |
| Internal → Portal | Status Submission/Order diubah | Lencana dan timeline berubah, notifikasi dibuat |
| Portal → Internal | Submission dikirim/diperbaiki | Masuk "Permintaan Masuk" staf + peringatan realtime |
| Portal → Internal | Perubahan preferensi reminder / data PIC | Data perusahaan internal diperbarui (dengan aturan 6.3), tercatat di audit log |
| Portal → Internal | Customer membuka/mengunduh dokumen atau membaca reminder | Dicatat sebagai bukti "dibaca" di log reminder |

**Ketentuan teknis:**
- Langganan WebSocket pada kanal `company:{company_id}`; **RLS** memastikan hanya baris milik perusahaan pengguna yang terkirim.
- Indikator koneksi ("Live" / "Menyambung ulang…") di sudut layar.
- Putus koneksi → reconnect otomatis + ambil ulang data; fallback polling 30 detik.
- Perubahan yang diterima saat pengguna sedang membuka formulir tidak menimpa isian; tampilkan banner "Data diperbarui — muat ulang".
- Seluruh akses data memakai token pengguna; **tidak ada** kunci layanan di sisi klien.

## 8. Aturan Bisnis & Visibilitas Data

1. Customer hanya melihat data `company_id` miliknya (ditegakkan di database, bukan hanya di UI).
2. Field yang **tidak** tampil: catatan internal, data follow-up/penawaran internal, nama pengguna staf selain Account Officer, dokumen tidak ditandai tampil.
3. Sisa hari dihitung terhadap tanggal WIB hari ini.
4. Sertifikat *Akan Jatuh Tempo* memakai ambang per jenis dari master data (default 90 hari).
5. Customer tidak dapat mengubah/menghapus data sertifikat; hanya mengajukan Submission.
6. Tombol **Ajukan Perpanjangan** hanya muncul untuk sertifikat berstatus *Akan Jatuh Tempo* atau *Kedaluwarsa* dan belum memiliki order perpanjangan berjalan.

## 9. Kebutuhan Non-Fungsional

| Kategori | Kebutuhan |
|---|---|
| Kinerja | Halaman utama dimuat < 2 detik pada 4G; daftar paginasi server-side |
| Responsif | **Mobile-first** (banyak PIC memakai ponsel), lalu tablet dan desktop |
| Keamanan | HTTPS, RLS, *rate limiting*, header keamanan (CSP, HSTS), unggahan dipindai tipe/ukuran, *signed URL* |
| Privasi | Kepatuhan UU PDP; persetujuan penggunaan data kontak untuk reminder |
| Aksesibilitas | Kontras memadai, status tidak hanya berbasis warna, navigasi keyboard |
| Ketersediaan | 99,5%; halaman *offline* ramah saat koneksi hilang |
| Observabilitas | Log error, pelacakan latensi realtime, alarm bila kanal realtime gagal |
| Audit | Aksi penting customer (login, unduh, submission, ubah profil) tercatat |

## 10. Rekomendasi Teknis

| Lapisan | Rekomendasi |
|---|---|
| Frontend | Next.js + TypeScript + Tailwind, PWA agar dapat dipasang di ponsel |
| Backend | Backend bersama dengan aplikasi internal (Supabase: Postgres, Auth, Storage, Realtime) |
| Domain | `portal.<domain-bki-komersil>`, terpisah dari `internal.` |
| State realtime | Hook langganan per tabel (`certificates`, `notifications`, `submissions`, `orders`) |
| Email | Penyedia email transaksional yang sama dengan PRD 1 |

## 11. Layar Utama

1. Login · Terima Undangan · Lupa Kata Sandi
2. Dashboard
3. My Company (Profil · Pengguna · Preferensi Reminder)
4. My Sertifikat (Daftar · Detail)
5. My Dokumen
6. Notifikasi
7. Submission (Pilih Jenis → Formulir → Dokumen → Tinjau) — P1
8. My Order (Daftar · Detail) — P1
9. Profil & Keamanan (kata sandi, MFA)

## 12. Kriteria Penerimaan

1. Pengguna perusahaan A tidak dapat melihat satu pun data perusahaan B, termasuk lewat manipulasi URL atau API.
2. Saat staf BKI mengubah `valid_until` sertifikat, kartu dashboard dan status di portal berubah < 3 detik **tanpa muat ulang**.
3. Reminder H-30 yang dikirim sistem tampil di timeline sertifikat dan lonceng notifikasi.
4. Dokumen "tidak tampil di portal" tidak dapat diunduh walau URL diketahui.
5. Submission selalu dimulai dari pemilihan jenis sertifikasi dan tidak ada langkah memilih kapal.
6. Submission dari tombol *Ajukan Perpanjangan* otomatis berisi jenis dan data sertifikat asal, dan muncul di "Permintaan Masuk" aplikasi internal secara realtime.
7. Setelah order perpanjangan selesai, sertifikat baru tampil dan sertifikat lama berstatus *Diperpanjang*.
8. Tidak ada teks, menu, atau field yang merujuk ke BKI Kelas/klasifikasi kapal.
9. Layar utama dapat dipakai nyaman pada lebar 360 px.

## 13. Rencana Rilis

| Fase | Isi | Estimasi |
|---|---|---|
| **P-M1** | Auth + undangan, My Company, My Sertifikat, My Dokumen (baca) | 3 minggu |
| **P-M2** | Dashboard, Notifikasi, realtime penuh, preferensi reminder | 2–3 minggu |
| **P-M3** | Submission + My Order, tombol Ajukan Perpanjangan | 3–4 minggu |
| **P-M4** | PWA, UAT dengan 3–5 perusahaan pilot, pelatihan, peluncuran bertahap | 2 minggu |

Ketergantungan: P-M1 membutuhkan M1 PRD 1 (skema + RLS); P-M2 membutuhkan mesin reminder M2 PRD 1.

## 14. Risiko & Pertanyaan Terbuka

| # | Risiko / Pertanyaan | Mitigasi / Keputusan |
|---|---|---|
| 1 | Kebocoran data antar perusahaan | RLS wajib, uji penetrasi akses lintas-perusahaan sebelum rilis |
| 2 | Customer enggan memakai portal | Reminder berisi tautan langsung, onboarding singkat, pilot dulu |
| 3 | Satu pengguna mengurus banyak perusahaan (grup usaha) | **Perlu konfirmasi**; v1 satu perusahaan per pengguna |
| 4 | Daftar field formulir Submission per jenis sertifikasi | **Perlu konfirmasi** dengan tim BKI Komersil; dibuat dinamis lewat master data |
| 5 | Persetujuan data PIC untuk reminder | Teks persetujuan disusun bersama bagian hukum BKI |
| 6 | Apakah customer boleh mengubah data PIC langsung | Usulan: ya dengan OTP; **perlu konfirmasi** |

## 15. Lampiran: Prompt Ringkas untuk Code Agent

```
Bangun portal customer "CertTrack Portal" untuk BKI Cabang Komersil Pontianak
(BUKAN BKI Kelas; tidak ada konsep kapal/klas) sesuai PRD-2.
Gunakan backend bersama dengan aplikasi internal (skema di PRD-1 bagian 7):
Next.js + TypeScript + Tailwind + Supabase (Auth, Postgres RLS, Storage, Realtime).
Mobile-first, Bahasa Indonesia, zona waktu Asia/Pontianak.
Mulai P-M1: login via undangan, My Company, My Sertifikat (daftar + detail),
My Dokumen. Pastikan RLS per company_id dan langganan realtime pada tabel certificates.
Submission selalu diawali memilih jenis sertifikasi.
```

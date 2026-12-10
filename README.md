# Portal Customer BKI Komersil

Portal pemantauan sertifikat untuk customer BKI Komersil Pontianak. Next.js 16 + Tailwind 4 + Supabase.

## Demo mode

Belum ada Supabase credentials? Portal jalan dengan data in-memory (`lib/store.ts`):

```bash
npm install
npm run dev
```

Buka `http://localhost:3000` — redirect ke `/dashboard`. Klik **Masuk** di `/login` juga masuk tanpa kredensial. Data reset saat server restart.

## Supabase

Salin `.env.example` ke `.env.local`, isi URL + anon key + service role key. Setelah itu auth di `/login` memakai `signInWithPassword`, dan `proxy.ts` memblokir route privat untuk user belum login.

Belum ada: migration SQL, RLS, seed, realtime, wiring query Supabase menggantikan `lib/store.ts`.

## Scripts

- `npm run dev` — dev server
- `npm run build` — production build (Turbopack + Cache Components)
- `npm run lint` — ESLint
- `npx tsc --noEmit` — cek TypeScript

## Halaman

| Route | Status |
|---|---|
| `/dashboard` | Ringkasan + perlu perhatian |
| `/company` | Profil perusahaan |
| `/sertifikat`, `/sertifikat/[id]` | Daftar + detail |
| `/dokumen` | Daftar dokumen |
| `/notifikasi` | Daftar notifikasi + badge belum dibaca |
| `/profil` | Akun + keamanan (tampilan) |
| `/submission` | Placeholder (P1) |
| `/login`, `/reset` | Auth UI + Supabase |

## Catatan implementasi

- `proxy.ts` (bukan `middleware.ts`) — konvensi Next 16.
- `app/sertifikat/[id]/page.tsx` pakai `params: Promise<...>` dan `instant = false` untuk prerender dinamis.
- `export const dynamic = "force-dynamic"` tidak kompatibel dengan `cacheComponents: true`.
- Warna status: hijau=Aktif, kuning=Akan Jatuh Tempo, merah=Kedaluwarsa, biru=Dalam Perpanjangan, abu=Diperpanjang/Dicabut.

Bagian dari IDSurvey dan Danantara · PT Biro Klasifikasi Indonesia (Persero).


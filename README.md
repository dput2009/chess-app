# Bidak ♞

Web catur online untuk kelompok tertutup: main dengan teman via tautan, lawan komputer (Stockfish), dan liga round-robin.
Proyek belajar/portofolio.

## Stack
- **Next.js 16** (App Router, Turbopack, Cache Components) di **Vercel**
- **Supabase** (Postgres, Auth Google, Realtime, Edge Functions) — region Singapore
- `chess.js` (aturan), `react-chessboard` (papan), Stockfish 19 WASM di Web Worker (lawan komputer dan analisis)

## Status
| Fase | Isi | Status |
|---|---|---|
| F0 | Login Google, skema DB + RLS | ✅ |
| F1 | Papan satu layar, aturan lengkap, navigasi langkah, PGN, riwayat + replay | ✅ |
| F2 | Tantang teman via link + jam catur server (tanpa undo), menonton & komentar live | ✅ |
| F3 | Liga round-robin + klasemen, beberapa ronde per malam (kandang-tandang) | ✅ |
| F4 | Lawan komputer (Stockfish, level 1–8, dengan undo) | ✅ |
| F4b | Game Review: akurasi, grafik peluang menang, penanda langkah keliru | ✅ |
| F4c | Sinyal fair-play untuk pengelola liga | ⏳ |
| F5 | Lisensi, halaman Tentang, halaman 404/galat | ✅ |
| F5a | Tema Sistem / Terang / Gelap, daftar penonton live | ✅ |
| F5b | Suara game (mulai, skak, skakmat, menyerah) | ✅ |
| F5c | Notifikasi push (jadwal, room dibuka, lawan menunggu) | ✅ |

## Menjalankan lokal
```bash
cp .env.example .env.local   # isi URL & publishable key Supabase
npm install
npm run dev                  # http://localhost:3000
npm test                     # unit test aturan catur
```

Supabase lokal (opsional, butuh Docker): `npx supabase start` menerapkan migrasi dan `supabase/seed.sql`
(10 akun tes `tes1..tes10@bidak.local`, tes1 admin). Arahkan `.env.local` ke URL lokal; halaman login
lalu menampilkan pemilih akun tes. Seed tidak pernah dijalankan oleh `supabase db push`.

## Deploy
Live: https://chess-app-beta-six.vercel.app

Merge/push ke `main` = deploy otomatis:
- **Frontend** → integrasi Git Vercel (preview URL untuk branch/PR lain).
- **Supabase** (migration + Edge Functions) → `.github/workflows/deploy-supabase.yml`, hanya jalan kalau folder `supabase/` berubah.
  Butuh GitHub Secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`; tanpa itu job dilewati dengan warning.

### Notifikasi push
Trigger database mengisi `private.push_outbox`, lalu memanggil Edge Function `push-send` lewat `pg_net`. Yang perlu disiapkan sekali per proyek:
- Secret Edge Function: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `PUSH_DISPATCH_SECRET`.
- Supabase Vault: `push_dispatch_url` (alamat fungsi `push-send`) dan `push_dispatch_secret` (sama dengan `PUSH_DISPATCH_SECRET`). Tanpa keduanya notifikasi tidak dikirim, dan bagian lain tetap berjalan.
- Deploy fungsi dengan `--no-verify-jwt`; fungsi memeriksa rahasianya sendiri.

## Keamanan
- Akun baru aktif lewat tautan undangan (tantangan atau liga); admin bisa membuka pendaftaran untuk umum. Email pemain tidak bisa dibaca dari aplikasi.
- Client hanya **membaca** tabel game; semua penulisan langkah lewat server (Edge Function) agar tidak bisa dicurangi dari browser.
- Analisis game dihitung di browser, jadi server tidak bisa menjamin kebenarannya. Pengaturan engine tetap dan deterministik (kedalaman 14, satu thread, hash kosong per posisi) supaya siapa pun bisa menghitung ulang dan membandingkan.
- Jangan pernah commit `service_role`/secret key.

## Akurasi
Rumus akurasi mengikuti metode yang dipublikasikan Lichess: https://lichess.org/page/accuracy (`lib/analysis/accuracy.ts`).

## Lisensi
Copyright (C) 2026 dput2009.

Bidak adalah perangkat lunak bebas dengan lisensi [GNU GPL versi 3 atau yang lebih baru](LICENSE).
Lisensi ini dipilih karena aplikasi ikut mendistribusikan engine Stockfish (GPL-3.0) ke browser pengguna.

Komponen pihak ketiga (Stockfish, gambar bidak Cburnett, huruf, pustaka npm) beserta lisensinya
tercantum di [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) dan di halaman `/tentang` aplikasi.

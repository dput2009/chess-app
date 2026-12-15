# Bidak ♞

Web catur online untuk kelompok tertutup: main dengan teman via tautan, lawan komputer (Stockfish), dan liga round-robin.
Proyek belajar/portofolio.

## Stack
- **Next.js 16** (App Router, Turbopack, Cache Components) di **Vercel**
- **Supabase** (Postgres, Auth Google, Realtime, Edge Functions) — region Singapore
- `chess.js` (aturan), `react-chessboard` (papan), Stockfish WASM (AI, fase 4)

## Status
| Fase | Isi | Status |
|---|---|---|
| F0 | Login Google, skema DB + RLS | ✅ |
| F1 | Papan satu layar, aturan lengkap, navigasi langkah, PGN, riwayat + replay | ✅ |
| F2 | Tantang teman via link + jam catur server (tanpa undo), menonton & komentar live | ✅ |
| F3 | Liga round-robin + klasemen | ✅ |
| F4 | Lawan komputer (Stockfish, level 1–8, dengan undo) | ✅ |
| F4b | Game Review: akurasi, grafik peluang menang, penanda langkah keliru | ✅ |
| F4c | Sinyal fair-play untuk pengelola liga | ⏳ |
| F5 | Rilis, polish, suara | ⏳ |

## Menjalankan lokal
```bash
cp .env.example .env.local   # isi URL & publishable key Supabase
npm install
npm run dev                  # http://localhost:3000
npm test                     # unit test aturan catur
```

## Keamanan
- Akun baru aktif lewat tautan undangan (tantangan atau liga); admin bisa membuka pendaftaran untuk umum. Email pemain tidak bisa dibaca dari aplikasi.
- Client hanya **membaca** tabel game; semua penulisan langkah lewat server (Edge Function) agar tidak bisa dicurangi dari browser.
- Analisis game dihitung di browser, jadi server tidak bisa menjamin kebenarannya. Pengaturan engine tetap dan deterministik (kedalaman 14, satu thread, hash kosong per posisi) supaya siapa pun bisa menghitung ulang dan membandingkan.
- Jangan pernah commit `service_role`/secret key.

## Akurasi
Rumus akurasi mengikuti metode yang dipublikasikan Lichess: https://lichess.org/page/accuracy (`lib/analysis/accuracy.ts`).

## Lisensi
Rencana: GPL-3.0 (mengikuti Stockfish yang ikut didistribusikan pada fase 4).

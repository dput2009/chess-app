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
| F0 | Login Google + allowlist email, skema DB + RLS | ✅ |
| F1 | Papan satu layar, aturan lengkap, navigasi langkah, PGN, riwayat + replay | ✅ |
| F2 | Tantang teman via link + jam catur server (tanpa undo) | ⏳ |
| F3 | Liga round-robin + klasemen | ⏳ |
| F4 | Lawan komputer (Stockfish, level 1–8, dengan undo) | ⏳ |
| F5 | Rilis, polish, suara | ⏳ |

## Menjalankan lokal
```bash
cp .env.example .env.local   # isi URL & publishable key Supabase
npm install
npm run dev                  # http://localhost:3000
npm test                     # unit test aturan catur
```

## Keamanan
- Pendaftaran akun hanya untuk email di tabel `allowed_emails` (trigger `before insert` pada `auth.users`).
- Client hanya **membaca** tabel game; semua penulisan langkah lewat server (Edge Function) agar tidak bisa dicurangi dari browser.
- Jangan pernah commit `service_role`/secret key.

## Lisensi
Rencana: GPL-3.0 (mengikuti Stockfish yang ikut didistribusikan pada fase 4).

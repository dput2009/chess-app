-- =====================================================================
-- 0004: ai_games → offline_games (vs komputer + satu layar)
-- Game yang dimainkan di satu perangkat disimpan oleh client setelah selesai,
-- lalu tampil di halaman Riwayat. Tabel ai_games masih kosong saat migrasi ini.
-- =====================================================================
alter table public.ai_games rename to offline_games;

alter table public.offline_games
  add column mode text not null default 'ai' check (mode in ('ai', 'local')),
  add column ply_count int not null default 0 check (ply_count between 0 and 1000);

alter table public.offline_games alter column mode drop default;
alter table public.offline_games alter column level drop not null;
alter table public.offline_games alter column player_color drop not null;

alter table public.offline_games
  add constraint offline_games_mode_fields check (
    (mode = 'ai'    and level is not null and player_color is not null) or
    (mode = 'local' and level is null     and player_color is null)
  );

alter policy "lihat game AI sendiri"  on public.offline_games rename to "lihat game offline sendiri";
alter policy "simpan game AI sendiri" on public.offline_games rename to "simpan game offline sendiri";

create index offline_games_player_idx on public.offline_games (player_id, created_at desc);

-- Riwayat bersama: semua anggota bisa melihat game online yang selesai dalam 7 hari terakhir.
-- Lebih lama dari itu hanya untuk pemainnya, anggota liganya (bila game liga), dan admin.
-- Tidak ada data yang dihapus; game yang menunggu/berjalan tetap terlihat (undangan & menonton live).

create or replace function private.in_fixture_league(p_fixture_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.league_fixtures f
      join public.leagues l on l.id = f.league_id
     where f.id = p_fixture_id
       and (l.created_by = (select auth.uid())
            or exists (select 1 from public.league_members m
                        where m.league_id = f.league_id and m.player_id = (select auth.uid()))));
$$;
revoke execute on function private.in_fixture_league(uuid) from public, anon;
grant  execute on function private.in_fixture_league(uuid) to authenticated;

alter policy "anggota lihat game" on public.games using (
  (select private.is_member())
  and (
    status in ('waiting', 'active')
    or coalesce(ended_at, created_at) > now() - interval '7 days'
    or (select auth.uid()) in (white_id, black_id, created_by)
    or (select private.is_admin())
    or (league_fixture_id is not null and private.in_fixture_league(league_fixture_id))
  )
);

-- Langkah & komentar mengikuti gamenya (subquery ini tunduk pada policy games di atas).
alter policy "anggota lihat langkah" on public.moves using (
  exists (select 1 from public.games g where g.id = game_id));
alter policy "anggota baca komentar" on public.game_comments using (
  exists (select 1 from public.games g where g.id = game_id));

create index if not exists games_finished_idx on public.games (ended_at desc) where status = 'finished';

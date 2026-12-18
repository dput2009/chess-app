-- Kalah otomatis bila terputus 60 detik saat giliran sendiri (keputusan pengguna 18-Des-2026).
--
-- * Klien pemain mengirim "denyut" lewat public.game_pulse tiap beberapa detik. Denyut dicatat di
--   private.game_presence (bukan di public.games, supaya tidak memicu siaran realtime).
-- * Denyut pemain yang menunggu sekaligus memeriksa lawannya: bila lawan sedang giliran, jamnya
--   berjalan dan belum habis, dan denyut terakhirnya sudah 60 detik lalu → game selesai,
--   termination 'abandoned', pemanggil menang. Bila jam habis lebih dulu, jalur 'timeout' yang berlaku.
-- * Hanya waktu saat giliran sendiri yang dihitung: acuan = yang lebih baru dari denyut terakhir
--   dan awal giliran (last_move_at).
-- * Pemain yang belum pernah mengirim denyut di game ini (klien lama, atau belum membuka game)
--   tidak pernah dikalahkan lewat jalur ini.

create table private.game_presence (
  game_id uuid not null references public.games(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (game_id, user_id)
);

alter table public.games drop constraint games_termination_check;
alter table public.games add constraint games_termination_check check (termination in (
  'checkmate', 'resign', 'timeout', 'stalemate', 'threefold',
  'fifty_moves', 'insufficient_material', 'agreement', 'abort', 'forfeit', 'expired', 'abandoned'));

create or replace function private.abandon_after()
returns interval
language sql immutable
set search_path = ''
as $$ select interval '60 seconds' $$;

create or replace function public.game_pulse(p_game_id uuid)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  g public.games%rowtype;
  opp uuid;
  opp_seen timestamptz;
  t timestamptz := clock_timestamp();
begin
  select * into g from public.games where id = p_game_id;
  if not found or not (me = g.white_id or me = g.black_id) then
    raise exception 'NOT_PLAYER' using errcode = '42501';
  end if;

  if g.status = 'active' then
    insert into private.game_presence as p (game_id, user_id, seen_at)
    values (g.id, me, t)
    on conflict (game_id, user_id) do update set seen_at = excluded.seen_at
      where p.seen_at < excluded.seen_at - interval '2 seconds';

    opp := case when me = g.white_id then g.black_id else g.white_id end;
    select seen_at into opp_seen from private.game_presence where game_id = g.id and user_id = opp;

    if opp_seen is not null
       and g.ply >= 2 and g.last_move_at is not null
       and opp = (case when g.ply % 2 = 0 then g.white_id else g.black_id end)
       and t - greatest(opp_seen, g.last_move_at) >= private.abandon_after() then
      -- Kunci lalu periksa ulang: langkah atau denyut lawan bisa masuk bersamaan.
      select * into g from public.games where id = p_game_id for update;
      select seen_at into opp_seen from private.game_presence where game_id = g.id and user_id = opp;
      t := clock_timestamp();
      if g.status = 'active' and g.ply >= 2 and g.last_move_at is not null
         and opp = (case when g.ply % 2 = 0 then g.white_id else g.black_id end)
         and t - greatest(opp_seen, g.last_move_at) >= private.abandon_after()
         -- jam lawan belum habis; bila sudah habis, biarkan jalur 'timeout'
         and (case when g.ply % 2 = 0 then g.white_ms else g.black_ms end)
             > extract(epoch from (t - g.last_move_at)) * 1000 then
        update public.games
           set status = 'finished',
               result = case when me = g.white_id then '1-0' else '0-1' end,
               termination = 'abandoned',
               ended_at = now(),
               draw_offer_by = null
         where id = g.id
        returning * into g;
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'ply', g.ply,
    'status', g.status,
    'draw_offer_by', g.draw_offer_by,
    'opp_seen_at', opp_seen,
    'now', clock_timestamp());
end;
$$;

revoke execute on function public.game_pulse(uuid) from public, anon;
grant  execute on function public.game_pulse(uuid) to authenticated;

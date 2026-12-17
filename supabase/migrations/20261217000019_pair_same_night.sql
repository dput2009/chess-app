-- =====================================================================
-- 0019: Liga "satu lawan per malam"
-- * leagues.pair_same_night: kedua pertemuan pasangan (Putih lalu Hitam) dimainkan
--   di malam yang sama. Pemeriksaan "pertemuan kedua di hari lain" saat jadwal ulang
--   dilewati untuk liga seperti ini. Belum ada di formulir; diatur lewat SQL.
-- =====================================================================

alter table public.leagues add column pair_same_night boolean not null default false;

create or replace function public.reschedule_fixture(p_fixture_id uuid, p_at timestamptz)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  f public.league_fixtures%rowtype;
  l public.leagues%rowtype;
  o record;
  r int;
  dur interval;
  slot interval;
  who uuid;
begin
  select * into f from public.league_fixtures where id = p_fixture_id;
  if not found then
    raise exception 'FIXTURE_NOT_FOUND' using errcode = 'P0002';
  end if;
  l := private.lock_league_as_manager(f.league_id);
  if l.status not in ('pairing', 'active') then
    raise exception 'LEAGUE_NOT_ACTIVE' using errcode = '22023';
  end if;
  select * into f from public.league_fixtures where id = p_fixture_id for update;
  if f.status not in ('scheduled', 'open') or f.game_id is not null then
    raise exception 'FIXTURE_CLOSED' using errcode = '22023';
  end if;
  if p_at is null or p_at <= now() then
    raise exception 'BAD_SCHEDULE' using errcode = '22023';
  end if;

  -- kandang dan tandang tidak boleh di hari yang sama (kecuali liga satu lawan per malam)
  if not l.pair_same_night and exists (
    select 1 from public.league_fixtures x
     where x.league_id = f.league_id and x.id <> f.id and x.status <> 'annulled'
       and x.white_id = f.black_id and x.black_id = f.white_id
       and private.league_play_date(coalesce(x.scheduled_at, x.chain_after)) = private.league_play_date(p_at)) then
    raise exception 'SAME_DAY_PAIR' using errcode = '22023';
  end if;

  r := case when l.schedule_mode = 'dated' then greatest(l.rounds_per_night, 1) else 1 end;
  dur := private.league_game_length(l);
  slot := dur + make_interval(mins => l.session_break_min);
  select x.white_id, x.black_id, x.starts into o
    from (
      select g.*,
             -- game rangkaian belum punya jam pasti: perkirakan dari urutannya malam itu
             coalesce(g.scheduled_at, g.chain_after + ((g.round - 1) % r) * slot) as starts
        from public.league_fixtures g
       where g.league_id = f.league_id and g.id <> f.id
         and g.status in ('scheduled', 'open', 'playing')
         and (g.white_id in (f.white_id, f.black_id) or g.black_id in (f.white_id, f.black_id))
         -- rangkaian malam yang sama setelah game ini ikut bergeser sendiri
         and not (g.scheduled_at is null and g.round > f.round and (g.round - 1) / r = (f.round - 1) / r
                  and private.league_play_date(g.chain_after) = private.league_play_date(p_at))
    ) x
   where x.starts < p_at + slot and p_at < x.starts + slot
   order by x.starts limit 1;
  if found then
    who := case when o.white_id in (f.white_id, f.black_id) then o.white_id else o.black_id end;
    raise exception 'PLAYER_BUSY' using errcode = '22023',
      detail = format('%s main vs %s pukul %s–%s WIB (%s). Dengan jeda %s menit, paling cepat %s.',
        private.player_name(who),
        private.player_name(case when who = o.white_id then o.black_id else o.white_id end),
        private.wib_time(o.starts), private.wib_time(o.starts + dur), private.wib_day(o.starts),
        l.session_break_min,
        private.wib_time(date_trunc('minute', o.starts + slot + interval '59 seconds')));
  end if;

  update public.league_fixtures
     set scheduled_at = p_at,
         opens_at = p_at - make_interval(mins => l.open_before_min),
         chain_after = null,
         status = 'scheduled',
         white_checkin_at = null,
         black_checkin_at = null
   where id = p_fixture_id;
  perform private.league_tick(f.league_id);
end;
$$;

-- =====================================================================
-- 0018: Tanggal libur liga + pemeriksaan bentrok saat jadwal ulang
-- * leagues.off_dates: tanggal (WIB) tanpa pertandingan. Malam yang jatuh di
--   tanggal itu dilewati, malam berikutnya bergeser.
-- * reschedule_fixture: slot satu game = perkiraan lama game + jeda antar game.
--   Yang diperiksa termasuk game rangkaian (belum punya jam pasti). Bila bentrok,
--   pesan menyebut pemain, lawan, dan jamnya. Dua pertemuan pasangan yang sama
--   tidak boleh jatuh di hari yang sama.
-- * league_open_chained: game susulan dari malam lain tidak lagi menahan game
--   rangkaian malam ini bila masih cukup waktu untuk memainkannya lebih dulu.
-- =====================================================================

alter table public.leagues
  add column off_dates date[] not null default '{}' check (cardinality(off_dates) <= 60);

-- Lama satu game (perkiraan; sama dengan estimatedGameMs di lib/league/time.ts)
create or replace function private.league_game_length(l public.leagues)
returns interval
language sql immutable
set search_path = ''
as $$
  select make_interval(secs => (2.0 * l.base_ms + 80.0 * l.inc_ms) / 1000);
$$;

-- Tanggal malam main: lewat tengah malam masih terhitung malam sebelumnya
create or replace function private.league_play_date(t timestamptz)
returns date
language sql stable
set search_path = ''
as $$
  select ((t - interval '12 hours') at time zone 'Asia/Jakarta')::date;
$$;

-- Jam mulai malam ke-n (0 = malam pertama), tanggal libur dilewati (sama dengan nightStartIso di lib/league/time.ts)
create or replace function private.league_night_at(l public.leagues, p_night int)
returns timestamptz
language sql stable
set search_path = ''
as $$
  select t from (
    select l.first_round_at + make_interval(days => k * l.round_interval_days) as t
      from generate_series(0, p_night + cardinality(l.off_dates)) k
  ) c
  where not ((c.t at time zone 'Asia/Jakarta')::date = any (l.off_dates))
  order by t offset p_night limit 1;
$$;

create or replace function private.league_assign_times(p_league_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype;
  r int;
begin
  select * into l from public.leagues where id = p_league_id;
  r := case when l.schedule_mode = 'dated' then greatest(l.rounds_per_night, 1) else 1 end;
  update public.league_fixtures f
     set scheduled_at = case
           when l.schedule_mode = 'dated' and (f.round - 1) % r = 0 then private.league_night_at(l, (f.round - 1) / r)
           when l.schedule_mode = 'dated' then null
           when f.round = 1 then l.first_round_at
           else null
         end,
         chain_after = case
           when l.schedule_mode = 'dated' and (f.round - 1) % r <> 0 then private.league_night_at(l, (f.round - 1) / r)
         end
   where f.league_id = p_league_id and f.status = 'scheduled';
  update public.league_fixtures f
     set opens_at = f.scheduled_at - make_interval(mins => l.open_before_min)
   where f.league_id = p_league_id and f.status = 'scheduled';
end;
$$;

create or replace function private.league_open_chained(p_league_id uuid, p_break_min int)
returns int
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype;
  f record;
  r int;
  slot interval;
  n int := 0;
begin
  select * into l from public.leagues where id = p_league_id;
  r := greatest(l.rounds_per_night, 1);
  slot := private.league_game_length(l) + make_interval(mins => p_break_min);
  for f in
    select * from public.league_fixtures
     where league_id = p_league_id and status = 'scheduled'
       and scheduled_at is null and chain_after is not null and chain_after <= now()
     order by round, board
  loop
    continue when exists (
      select 1 from public.league_fixtures g
       where g.league_id = p_league_id and g.id <> f.id
         and (g.white_id in (f.white_id, f.black_id) or g.black_id in (f.white_id, f.black_id))
         and (g.status in ('open', 'playing')
              -- game sebelumnya malam ini yang belum dimainkan (dirangkai, atau berjam di malam yang sama)
              or (g.status = 'scheduled' and g.round < f.round
                  and (g.scheduled_at is null
                       or ((g.round - 1) / r = (f.round - 1) / r and g.scheduled_at < f.chain_after + interval '18 hours')))
              -- game susulan dari malam lain: menahan hanya bila waktunya tidak cukup untuk main dulu
              or (g.status = 'scheduled' and (g.round - 1) / r <> (f.round - 1) / r
                  and g.scheduled_at < now() + slot)));
    update public.league_fixtures
       set status = 'open',
           opens_at = now(),
           scheduled_at = now() + make_interval(mins => p_break_min),
           chain_after = null,
           white_checkin_at = null,
           black_checkin_at = null
     where id = f.id and status = 'scheduled';
    n := n + 1;
  end loop;
  return n;
end;
$$;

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

  -- kandang dan tandang tidak boleh di hari yang sama
  if exists (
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

-- Parameter baru p_off_dates (null = tidak diubah)
drop function public.update_league_schedule(uuid, timestamptz, timestamptz, int, int, int, int, int);
create function public.update_league_schedule(
  p_league_id uuid,
  p_registration_until timestamptz,
  p_first_round_at timestamptz,
  p_round_interval_days int default null,
  p_open_before_min int default null,
  p_grace_min int default null,
  p_rounds_per_night int default null,
  p_session_break_min int default null,
  p_off_dates date[] default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype := private.lock_league_as_manager(p_league_id);
  new_rpn int;
  new_off date[];
begin
  if l.status not in ('registration', 'pairing') then
    raise exception 'LEAGUE_ALREADY_STARTED' using errcode = '22023';
  end if;
  if p_first_round_at < p_registration_until or p_first_round_at <= now() then
    raise exception 'BAD_SCHEDULE' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct d order by d), '{}') into new_off from unnest(coalesce(p_off_dates, l.off_dates)) d where d is not null;
  if (p_first_round_at at time zone 'Asia/Jakarta')::date = any (new_off) then
    raise exception 'FIRST_NIGHT_OFF' using errcode = '22023';
  end if;
  new_rpn := case when l.schedule_mode = 'dated' then coalesce(p_rounds_per_night, l.rounds_per_night) else 1 end;
  update public.leagues
     set registration_until = p_registration_until,
         first_round_at = p_first_round_at,
         round_interval_days = case when schedule_mode = 'dated' then coalesce(p_round_interval_days, round_interval_days) end,
         rounds_per_night = new_rpn,
         open_before_min = coalesce(p_open_before_min, open_before_min),
         grace_min = coalesce(p_grace_min, grace_min),
         session_break_min = coalesce(p_session_break_min, session_break_min),
         off_dates = new_off
   where id = p_league_id;
  if l.status = 'pairing' and p_registration_until > l.registration_until and p_registration_until > now() then
    -- batas daftar diperpanjang → pendaftaran dibuka lagi, jadwal yang sudah diacak dihapus
    perform private.league_reset_pairing(p_league_id);
  elsif l.status = 'pairing' and new_rpn <> l.rounds_per_night then
    -- syarat "tidak bertemu dua kali semalam" bergantung pada R → susun ulang
    perform public.generate_league_schedule(p_league_id);
  else
    perform private.league_assign_times(p_league_id);
  end if;
end;
$$;

revoke execute on function public.update_league_schedule(uuid, timestamptz, timestamptz, int, int, int, int, int, date[]) from public, anon;
grant  execute on function public.update_league_schedule(uuid, timestamptz, timestamptz, int, int, int, int, int, date[]) to authenticated;
revoke execute on function private.league_game_length(public.leagues)     from public, anon, authenticated;
revoke execute on function private.league_play_date(timestamptz)          from public, anon, authenticated;
revoke execute on function private.league_night_at(public.leagues, int)   from public, anon, authenticated;

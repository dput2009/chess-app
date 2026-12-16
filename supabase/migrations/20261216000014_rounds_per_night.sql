-- =====================================================================
-- 0014: Liga dengan beberapa ronde per malam (mode 'dated')
-- * leagues.rounds_per_night (R): ronde dikelompokkan per malam. Ronde pertama
--   tiap malam berjam tetap (first_round_at + malam × round_interval_days).
-- * Ronde berikutnya di malam yang sama "dirangkai" per pemain: fixture dibuka
--   begitu kedua pemainnya selesai dengan game sebelumnya malam itu, lalu mulai
--   session_break_min menit kemudian. league_fixtures.chain_after = paling cepat
--   dibuka (awal malam); scheduled_at null sampai dibuka.
-- * Satu pemain tidak pernah memegang dua room sekaligus: room yang jatuh tempo
--   saat salah satu pemainnya masih bermain ikut dirangkai (tanpa WO).
-- * Double round-robin: urutan ronde putaran kedua diacak, dengan syarat pasangan
--   yang sama tidak bertemu dua kali dalam satu malam. Warna tetap ditukar.
-- * Jam per pertandingan bisa diatur pengelola sejak status 'pairing'; ditolak
--   bila bertabrakan dengan game lain salah satu pemainnya (PLAYER_BUSY).
-- R = 1 (bawaan) berperilaku sama seperti sebelumnya.
-- =====================================================================

alter table public.leagues
  add column rounds_per_night int not null default 1 check (rounds_per_night between 1 and 6);

alter table public.league_fixtures
  add column chain_after timestamptz;

comment on column public.leagues.rounds_per_night is 'Jumlah ronde per malam (mode dated). Ronde ke-2 dst. dirangkai per pemain.';
comment on column public.league_fixtures.chain_after is 'Fixture dirangkai: dibuka paling cepat pada waktu ini, setelah kedua pemain bebas.';

-- ---------------------------------------------------------------------
-- Helper
-- ---------------------------------------------------------------------
-- Pemain sedang memegang room lain (terbuka atau sedang bermain) di liga ini
create or replace function private.league_player_busy(p_league_id uuid, p_player uuid, p_except uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.league_fixtures o
     where o.league_id = p_league_id and o.id <> p_except
       and o.status in ('open', 'playing')
       and (o.white_id = p_player or o.black_id = p_player));
$$;

-- Buka fixture yang dirangkai bila kedua pemainnya bebas
create or replace function private.league_open_chained(p_league_id uuid, p_break_min int)
returns int
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  f record;
  n int := 0;
begin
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
                  and (g.scheduled_at is null or g.scheduled_at < f.chain_after + interval '18 hours'))));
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

-- ---------------------------------------------------------------------
-- Jam ronde
-- ---------------------------------------------------------------------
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
           when l.schedule_mode = 'dated' and (f.round - 1) % r = 0
             then l.first_round_at + make_interval(days => ((f.round - 1) / r) * l.round_interval_days)
           when l.schedule_mode = 'dated' then null
           when f.round = 1 then l.first_round_at
           else null
         end,
         chain_after = case
           when l.schedule_mode = 'dated' and (f.round - 1) % r <> 0
             then l.first_round_at + make_interval(days => ((f.round - 1) / r) * l.round_interval_days)
         end
   where f.league_id = p_league_id and f.status = 'scheduled';
  update public.league_fixtures f
     set opens_at = f.scheduled_at - make_interval(mins => l.open_before_min)
   where f.league_id = p_league_id and f.status = 'scheduled';
end;
$$;

-- ---------------------------------------------------------------------
-- Penyusunan jadwal: Berger + putaran kedua diacak per malam
-- ---------------------------------------------------------------------
create or replace function public.generate_league_schedule(p_league_id uuid)
returns int
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype := private.lock_league_as_manager(p_league_id);
  ids uuid[];
  n0 int;
  n int;
  cycle_rounds int;
  rpn int;
  pos int[];          -- pos[j] = posisi (1..cycle_rounds) ronde j putaran pertama di putaran kedua
  ok boolean;
  tries int := 0;
  r int;
  i int;
  ka int;
  kb int;
  a uuid;
  b uuid;
  white_is_a boolean;
  board int;
  c int;
  round_no int;
begin
  if l.status not in ('registration', 'pairing') then
    raise exception 'LEAGUE_ALREADY_STARTED' using errcode = '22023';
  end if;

  delete from public.league_fixtures where league_id = p_league_id;

  -- urutan acak → seed 0..n0-1
  with s as (
    select player_id, row_number() over (order by random()) - 1 as rn
      from public.league_members where league_id = p_league_id and status = 'registered'
  )
  update public.league_members m set seed = s.rn from s
   where m.league_id = p_league_id and m.player_id = s.player_id;

  select array_agg(player_id order by seed) into ids
    from public.league_members where league_id = p_league_id and status = 'registered';
  n0 := coalesce(array_length(ids, 1), 0);
  if n0 < 2 then
    raise exception 'NOT_ENOUGH_PLAYERS' using errcode = '22023';
  end if;

  n := n0 + (n0 % 2);          -- bila ganjil, indeks n-1 = bye (null)
  cycle_rounds := n - 1;
  rpn := case when l.schedule_mode = 'dated' then greatest(l.rounds_per_night, 1) else 1 end;

  -- Putaran kedua: urutan acak; pasangan yang sama tidak boleh jatuh di malam yang sama
  if l.double_round_robin then
    loop
      tries := tries + 1;
      select array_agg(x order by random()) into pos from generate_series(1, cycle_rounds) x;
      ok := true;
      for i in 1 .. cycle_rounds loop
        if (i - 1) / rpn = (cycle_rounds + pos[i] - 1) / rpn then
          ok := false;
          exit;
        end if;
      end loop;
      exit when ok or tries >= 2000;
    end loop;
    if not ok then
      raise exception 'SCHEDULE_CONSTRAINT' using errcode = '22023';
    end if;
  end if;

  for c in 0 .. (case when l.double_round_robin then 1 else 0 end) loop
    for r in 0 .. cycle_rounds - 1 loop
      board := 0;
      round_no := case when c = 0 then r + 1 else cycle_rounds + pos[r + 1] end;
      for i in 0 .. (n / 2) - 1 loop
        -- posisi 0 tetap (pemain n-1), posisi lain berotasi tiap ronde
        ka := case when i = 0 then n - 1 else (i - 1 + r) % (n - 1) end;
        kb := (n - 1 - i - 1 + r) % (n - 1);
        a := ids[ka + 1];       -- di luar jangkauan (bye) → null
        b := ids[kb + 1];
        continue when a is null or b is null;
        white_is_a := case when i = 0 then r % 2 = 0 else i % 2 = 1 end;
        if c = 1 then
          white_is_a := not white_is_a;   -- putaran kedua: warna ditukar (kandang-tandang)
        end if;
        board := board + 1;
        insert into public.league_fixtures (league_id, round, board, white_id, black_id)
        values (p_league_id, round_no, board,
                case when white_is_a then a else b end,
                case when white_is_a then b else a end);
      end loop;
    end loop;
  end loop;

  update public.leagues set status = 'pairing' where id = p_league_id;
  perform private.league_assign_times(p_league_id);
  return cycle_rounds * (case when l.double_round_robin then 2 else 1 end);
end;
$$;

-- ---------------------------------------------------------------------
-- Lanjutkan ronde / tutup liga (dikunci per liga)
-- ---------------------------------------------------------------------
create or replace function private.league_advance(p_league_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype;
  next_round int;
begin
  -- dua game yang selesai bersamaan diproses bergantian
  select * into l from public.leagues where id = p_league_id for update;
  if l.status <> 'active' then
    return;
  end if;

  if l.schedule_mode = 'session' then
    select min(round) into next_round
      from public.league_fixtures
     where league_id = p_league_id and status = 'scheduled' and scheduled_at is null;
    if next_round is not null and not exists (
         select 1 from public.league_fixtures
          where league_id = p_league_id and round < next_round
            and status in ('scheduled', 'open', 'playing')) then
      update public.league_fixtures
         set opens_at = now(),
             scheduled_at = now() + make_interval(mins => l.session_break_min),
             status = 'open'
       where league_id = p_league_id and round = next_round and status = 'scheduled';
    end if;
  else
    perform private.league_open_chained(p_league_id, l.session_break_min);
  end if;

  if not exists (select 1 from public.league_fixtures
                  where league_id = p_league_id and status in ('scheduled', 'open', 'playing')) then
    update public.leagues set status = 'finished', finished_at = now() where id = p_league_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Detak liga
-- ---------------------------------------------------------------------
create or replace function private.league_tick(p_league_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype;
  g record;
  due record;
  remaining bigint;
begin
  -- serialisasi: satu detak per liga pada satu waktu
  select * into l from public.leagues where id = p_league_id for update skip locked;
  if not found or l.status <> 'active' then
    return;
  end if;

  if l.schedule_mode = 'dated' then
    -- 1a) Room terbuka yang salah satu pemainnya sedang bermain di room lain → dirangkai (tanpa WO)
    update public.league_fixtures f
       set status = 'scheduled', scheduled_at = null, opens_at = null, chain_after = now(),
           white_checkin_at = null, black_checkin_at = null
     where f.league_id = p_league_id and f.status = 'open' and f.game_id is null
       and exists (select 1 from public.league_fixtures o
                    where o.league_id = p_league_id and o.id <> f.id and o.status = 'playing'
                      and (o.white_id in (f.white_id, f.black_id) or o.black_id in (f.white_id, f.black_id)));

    -- 1b) Buka room berjam tetap satu per satu; bila pemainnya masih memegang room lain → dirangkai
    for due in
      select * from public.league_fixtures
       where league_id = p_league_id and status = 'scheduled'
         and scheduled_at is not null and opens_at <= now()
       order by scheduled_at, round, board
    loop
      if private.league_player_busy(p_league_id, due.white_id, due.id)
         or private.league_player_busy(p_league_id, due.black_id, due.id) then
        update public.league_fixtures
           set scheduled_at = null, opens_at = null, chain_after = due.scheduled_at
         where id = due.id;
      else
        update public.league_fixtures set status = 'open' where id = due.id;
      end if;
    end loop;
  else
    -- 1) Buka room yang sudah waktunya
    update public.league_fixtures
       set status = 'open'
     where league_id = p_league_id and status = 'scheduled' and opens_at <= now();
  end if;

  -- 2) WO: lewat batas toleransi dan belum lengkap hadir
  update public.league_fixtures
     set status = 'forfeit',
         result = case
           when white_checkin_at is not null then '1-0'
           when black_checkin_at is not null then '0-1'
           else '0-0'
         end,
         finished_at = now()
   where league_id = p_league_id and status = 'open'
     and scheduled_at + make_interval(mins => l.grace_min) <= now();

  -- 3) Game liga yang ditinggalkan. Baris yang sedang dikunci langkah pemain dilewati
  --    (dicek lagi di detak berikutnya) supaya tidak terjadi deadlock.
  for g in
    select gm.id, gm.ply, gm.white_ms, gm.black_ms, gm.last_move_at, gm.started_at
      from public.games gm
      join public.league_fixtures fx on fx.id = gm.league_fixture_id
     where fx.league_id = p_league_id and gm.status = 'active'
       for update of gm skip locked
  loop
    if g.ply < 2 then
      -- langkah pertama tiap pemain wajib dalam 120 detik
      if now() - coalesce(g.last_move_at, g.started_at) > interval '120 seconds' then
        update public.games
           set status = 'finished',
               result = case when g.ply % 2 = 0 then '0-1' else '1-0' end,
               termination = 'forfeit', ended_at = now(), draw_offer_by = null
         where id = g.id and status = 'active' and ply = g.ply;
      end if;
    else
      -- jam habis tetapi tidak ada yang mengklaim (kedua pemain menutup halaman)
      remaining := case when g.ply % 2 = 0 then g.white_ms else g.black_ms end
                   - (extract(epoch from now() - g.last_move_at) * 1000)::bigint;
      if remaining < -5000 then
        update public.games
           set status = 'finished',
               result = case when g.ply % 2 = 0 then '0-1' else '1-0' end,
               termination = 'timeout', ended_at = now(), draw_offer_by = null,
               white_ms = case when g.ply % 2 = 0 then 0 else white_ms end,
               black_ms = case when g.ply % 2 = 1 then 0 else black_ms end
         where id = g.id and status = 'active' and ply = g.ply;
      end if;
    end if;
  end loop;

  -- 4) Lanjutkan ronde / buka rangkaian / tutup liga
  perform private.league_advance(p_league_id);
end;
$$;

-- ---------------------------------------------------------------------
-- Jam manual per pertandingan (sejak 'pairing')
-- ---------------------------------------------------------------------
create or replace function public.reschedule_fixture(p_fixture_id uuid, p_at timestamptz)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  f public.league_fixtures%rowtype;
  l public.leagues%rowtype;
  dur interval;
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
  if p_at <= now() then
    raise exception 'BAD_SCHEDULE' using errcode = '22023';
  end if;
  -- perkiraan durasi game (sama dengan estimatedGameMs di lib/league/time.ts)
  dur := make_interval(secs => (2.0 * l.base_ms + 80.0 * l.inc_ms) / 1000);
  if exists (
    select 1 from public.league_fixtures o
     where o.league_id = f.league_id and o.id <> f.id
       and o.status in ('scheduled', 'open', 'playing')
       and o.scheduled_at is not null
       and (o.white_id in (f.white_id, f.black_id) or o.black_id in (f.white_id, f.black_id))
       and o.scheduled_at < p_at + dur and p_at < o.scheduled_at + dur) then
    raise exception 'PLAYER_BUSY' using errcode = '22023';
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

-- ---------------------------------------------------------------------
-- RPC pengaturan: parameter baru rounds_per_night (+ jeda di update)
-- ---------------------------------------------------------------------
drop function public.create_league(text, int, int, text, timestamptz, timestamptz, int, boolean, int, int, int, int, text, boolean);
drop function public.update_league_schedule(uuid, timestamptz, timestamptz, int, int, int);

create function public.create_league(
  p_name text,
  p_base_ms int,
  p_inc_ms int,
  p_schedule_mode text,
  p_registration_until timestamptz,
  p_first_round_at timestamptz,
  p_round_interval_days int default null,
  p_double_round_robin boolean default false,
  p_open_before_min int default 15,
  p_grace_min int default 10,
  p_session_break_min int default 3,
  p_max_players int default 16,
  p_description text default null,
  p_join boolean default true,
  p_rounds_per_night int default 1
)
returns uuid
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  new_id uuid;
begin
  if not private.valid_time_control(p_base_ms, p_inc_ms) then
    raise exception 'BAD_TIME_CONTROL' using errcode = '22023';
  end if;
  if p_schedule_mode not in ('dated', 'session') then
    raise exception 'BAD_SCHEDULE_MODE' using errcode = '22023';
  end if;
  if p_registration_until <= now() or p_first_round_at < p_registration_until then
    raise exception 'BAD_SCHEDULE' using errcode = '22023';
  end if;
  if (select count(*) from public.leagues
       where created_by = me and status in ('registration', 'pairing', 'active')) >= 2 then
    raise exception 'TOO_MANY_LEAGUES' using errcode = '22023';
  end if;

  insert into public.leagues (name, created_by, base_ms, inc_ms, double_round_robin, schedule_mode,
                              registration_until, first_round_at, round_interval_days, rounds_per_night,
                              open_before_min, grace_min, session_break_min, max_players, description)
  values (btrim(p_name), me, p_base_ms, p_inc_ms, coalesce(p_double_round_robin, false), p_schedule_mode,
          p_registration_until, p_first_round_at,
          case when p_schedule_mode = 'dated' then coalesce(p_round_interval_days, 7) end,
          case when p_schedule_mode = 'dated' then coalesce(p_rounds_per_night, 1) else 1 end,
          p_open_before_min, p_grace_min, p_session_break_min, p_max_players,
          nullif(btrim(coalesce(p_description, '')), ''))
  returning id into new_id;

  if coalesce(p_join, true) then
    insert into public.league_members (league_id, player_id) values (new_id, me);
  end if;
  return new_id;
end;
$$;

create function public.update_league_schedule(
  p_league_id uuid,
  p_registration_until timestamptz,
  p_first_round_at timestamptz,
  p_round_interval_days int default null,
  p_open_before_min int default null,
  p_grace_min int default null,
  p_rounds_per_night int default null,
  p_session_break_min int default null
)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype := private.lock_league_as_manager(p_league_id);
  new_rpn int;
begin
  if l.status not in ('registration', 'pairing') then
    raise exception 'LEAGUE_ALREADY_STARTED' using errcode = '22023';
  end if;
  if p_first_round_at < p_registration_until or p_first_round_at <= now() then
    raise exception 'BAD_SCHEDULE' using errcode = '22023';
  end if;
  new_rpn := case when l.schedule_mode = 'dated' then coalesce(p_rounds_per_night, l.rounds_per_night) else 1 end;
  update public.leagues
     set registration_until = p_registration_until,
         first_round_at = p_first_round_at,
         round_interval_days = case when schedule_mode = 'dated' then coalesce(p_round_interval_days, round_interval_days) end,
         rounds_per_night = new_rpn,
         open_before_min = coalesce(p_open_before_min, open_before_min),
         grace_min = coalesce(p_grace_min, grace_min),
         session_break_min = coalesce(p_session_break_min, session_break_min)
   where id = p_league_id;
  if l.status = 'pairing' and new_rpn <> l.rounds_per_night then
    -- syarat "tidak bertemu dua kali semalam" bergantung pada R → susun ulang
    perform public.generate_league_schedule(p_league_id);
  else
    perform private.league_assign_times(p_league_id);
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Hak eksekusi
-- ---------------------------------------------------------------------
revoke execute on function private.league_player_busy(uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function private.league_open_chained(uuid, int)       from public, anon, authenticated;

revoke execute on function public.create_league(text, int, int, text, timestamptz, timestamptz, int, boolean, int, int, int, int, text, boolean, int) from public, anon;
revoke execute on function public.update_league_schedule(uuid, timestamptz, timestamptz, int, int, int, int, int) from public, anon;
grant execute on function public.create_league(text, int, int, text, timestamptz, timestamptz, int, boolean, int, int, int, int, text, boolean, int) to authenticated;
grant execute on function public.update_league_schedule(uuid, timestamptz, timestamptz, int, int, int, int, int) to authenticated;

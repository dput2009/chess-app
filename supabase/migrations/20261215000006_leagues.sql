-- =====================================================================
-- 0006: Liga (F3)
-- Alur: registration → (generate) pairing → (publish) active → finished
--       (cancelled bila dibatalkan sebelum mulai)
-- * Semua pemain boleh membuat liga; pembuat = pengelola (admin juga boleh).
-- * Jadwal: urutan peserta diacak sekali lalu disusun tabel Berger (circle
--   method) → setiap pasangan bertemu tepat sekali per siklus, selisih warna ≤ 1.
-- * Mode 'dated'  : ronde k dimulai first_round_at + (k-1) × round_interval_days.
--   Mode 'session': ronde berikutnya dibuka otomatis setelah ronde sebelumnya selesai.
-- * Room dibuka open_before_min sebelum mulai; pemain menekan Hadir. Game dimulai
--   begitu keduanya hadir. Lewat scheduled_at + grace_min: yang absen kalah WO,
--   keduanya absen = 0-0.
-- * Game liga: tanpa abort, tanpa rematch; langkah pertama wajib dalam 120 detik.
-- * private.league_tick() dijalankan pg_cron tiap menit + saat halaman dibuka.
-- =====================================================================

create extension if not exists pg_cron;

-- ---------------------------------------------------------------------
-- Struktur tabel (ketiga tabel liga masih kosong saat migrasi ini dibuat)
-- ---------------------------------------------------------------------
alter table public.leagues
  drop column round_days,
  drop column starts_at,
  drop constraint leagues_status_check;

alter table public.leagues
  add column description         text check (char_length(description) <= 500),
  add column schedule_mode       text not null default 'dated' check (schedule_mode in ('dated', 'session')),
  add column registration_until  timestamptz not null,
  add column first_round_at      timestamptz not null,
  add column round_interval_days int check (round_interval_days between 1 and 30),
  add column session_break_min   int not null default 3  check (session_break_min between 1 and 30),
  add column open_before_min     int not null default 15 check (open_before_min between 5 and 120),
  add column grace_min           int not null default 10 check (grace_min between 2 and 30),
  add column max_players         int not null default 16 check (max_players between 2 and 20),
  add column published_at        timestamptz,
  add column finished_at         timestamptz,
  add constraint leagues_status_check
    check (status in ('registration', 'pairing', 'active', 'finished', 'cancelled')),
  add constraint leagues_interval_by_mode
    check ((schedule_mode = 'dated') = (round_interval_days is not null)),
  add constraint leagues_registration_before_start
    check (registration_until <= first_round_at);

alter table public.leagues alter column status set default 'registration';
create index leagues_status_idx on public.leagues (status, first_round_at);
create index leagues_creator_idx on public.leagues (created_by, status);

alter table public.league_members
  add column status       text not null default 'registered' check (status in ('registered', 'withdrawn')),
  add column withdrawn_at timestamptz,
  add column seed         int;

create index league_members_player_idx on public.league_members (player_id);

alter table public.league_fixtures
  drop column due_at,
  drop column forfeit_by,
  drop constraint league_fixtures_status_check,
  drop constraint league_fixtures_result_check;

alter table public.league_fixtures
  add column board            int not null default 1 check (board >= 1),
  add column opens_at         timestamptz,
  add column scheduled_at     timestamptz,
  add column white_checkin_at timestamptz,
  add column black_checkin_at timestamptz,
  add column game_id          uuid unique references public.games (id) on delete set null,
  add column finished_at      timestamptz,
  add constraint league_fixtures_status_check
    check (status in ('scheduled', 'open', 'playing', 'done', 'forfeit', 'annulled')),
  add constraint league_fixtures_result_check
    check (result in ('1-0', '0-1', '1/2-1/2', '0-0')),
  add constraint league_fixtures_result_by_status check (
    case
      when status in ('done', 'forfeit') then result is not null
      when status = 'annulled' then true
      else result is null
    end),
  add constraint league_fixtures_double_forfeit_only check (result is distinct from '0-0' or status in ('forfeit', 'annulled'));

alter table public.league_fixtures alter column status set default 'scheduled';
create index league_fixtures_round_idx on public.league_fixtures (league_id, round, board);
create index league_fixtures_due_idx   on public.league_fixtures (status, opens_at) where status in ('scheduled', 'open');
create index league_fixtures_white_idx on public.league_fixtures (white_id);
create index league_fixtures_black_idx on public.league_fixtures (black_id);

-- Liga boleh dihapus tanpa menghapus game yang sudah dimainkan (tetap ada di riwayat)
alter table public.games
  drop constraint games_league_fixture_id_fkey,
  add constraint games_league_fixture_id_fkey
    foreign key (league_fixture_id) references public.league_fixtures (id) on delete set null;

-- ---------------------------------------------------------------------
-- Helper privat
-- ---------------------------------------------------------------------
create or replace function private.valid_time_control(p_base_ms int, p_inc_ms int)
returns boolean
language sql immutable
set search_path = ''
as $$
  select (p_base_ms, p_inc_ms) in ((180000, 2000), (300000, 3000), (600000, 5000), (900000, 10000), (1800000, 0));
$$;

-- Kunci liga untuk diubah oleh pengelola (pembuat liga atau admin)
create or replace function private.lock_league_as_manager(p_league_id uuid)
returns public.leagues
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  l public.leagues%rowtype;
begin
  select * into l from public.leagues where id = p_league_id for update;
  if not found then
    raise exception 'LEAGUE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if l.created_by <> me and not exists (select 1 from public.profiles where id = me and role = 'admin') then
    raise exception 'NOT_LEAGUE_MANAGER' using errcode = '42501';
  end if;
  return l;
end;
$$;

-- Hitung ulang jam ronde untuk fixture yang belum dibuka
create or replace function private.league_assign_times(p_league_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype;
begin
  select * into l from public.leagues where id = p_league_id;
  update public.league_fixtures f
     set scheduled_at = case
           when l.schedule_mode = 'dated' then l.first_round_at + make_interval(days => (f.round - 1) * l.round_interval_days)
           when f.round = 1 then l.first_round_at
           else null
         end
   where f.league_id = p_league_id and f.status = 'scheduled';
  update public.league_fixtures f
     set opens_at = f.scheduled_at - make_interval(mins => l.open_before_min)
   where f.league_id = p_league_id and f.status = 'scheduled';
end;
$$;

-- Hapus jadwal & kembali ke pendaftaran (dipakai bila peserta berubah saat pairing)
create or replace function private.league_reset_pairing(p_league_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  delete from public.league_fixtures where league_id = p_league_id;
  update public.league_members set seed = null where league_id = p_league_id;
  update public.leagues set status = 'registration' where id = p_league_id and status = 'pairing';
end;
$$;

-- Mulai game untuk fixture yang kedua pemainnya hadir
create or replace function private.league_start_game(p_fixture_id uuid)
returns uuid
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  f public.league_fixtures%rowtype;
  l public.leagues%rowtype;
  new_id uuid;
begin
  select * into f from public.league_fixtures where id = p_fixture_id for update;
  if f.game_id is not null then
    return f.game_id;
  end if;
  select * into l from public.leagues where id = f.league_id;
  insert into public.games (created_by, white_id, black_id, status, base_ms, inc_ms, white_ms, black_ms,
                            started_at, league_fixture_id)
  values (f.white_id, f.white_id, f.black_id, 'active', l.base_ms, l.inc_ms, l.base_ms, l.base_ms,
          now(), f.id)
  returning id into new_id;
  update public.league_fixtures set game_id = new_id, status = 'playing' where id = f.id;
  return new_id;
end;
$$;

-- Mode sesi: buka ronde berikutnya bila ronde sebelumnya selesai; tutup liga bila semua selesai
create or replace function private.league_advance(p_league_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype;
  next_round int;
begin
  select * into l from public.leagues where id = p_league_id;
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
  end if;

  if not exists (select 1 from public.league_fixtures
                  where league_id = p_league_id and status in ('scheduled', 'open', 'playing')) then
    update public.leagues set status = 'finished', finished_at = now() where id = p_league_id;
  end if;
end;
$$;

-- Satu "detak" liga: buka room, proses WO, akhiri game yang terbengkalai, lanjutkan ronde
create or replace function private.league_tick(p_league_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype;
  g record;
  remaining bigint;
begin
  -- serialisasi: satu detak per liga pada satu waktu
  select * into l from public.leagues where id = p_league_id for update skip locked;
  if not found or l.status <> 'active' then
    return;
  end if;

  -- 1) Buka room yang sudah waktunya
  update public.league_fixtures
     set status = 'open'
   where league_id = p_league_id and status = 'scheduled' and opens_at <= now();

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

  -- 3) Game liga yang ditinggalkan
  for g in
    select gm.id, gm.ply, gm.white_ms, gm.black_ms, gm.last_move_at, gm.started_at
      from public.games gm
      join public.league_fixtures f on f.id = gm.league_fixture_id
     where f.league_id = p_league_id and gm.status = 'active'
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

  -- 4) Lanjutkan ronde (mode sesi) / tutup liga
  perform private.league_advance(p_league_id);
end;
$$;

create or replace function private.league_tick_all()
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  lid uuid;
begin
  for lid in select id from public.leagues where status = 'active' loop
    perform private.league_tick(lid);
  end loop;
end;
$$;

-- Hasil game liga → fixture
create or replace function private.on_league_game_finished()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  lid uuid;
begin
  update public.league_fixtures
     set status = 'done', result = new.result, finished_at = coalesce(new.ended_at, now())
   where id = new.league_fixture_id and status = 'playing'
  returning league_id into lid;
  if lid is not null then
    perform private.league_advance(lid);
  end if;
  return null;
end;
$$;

create trigger games_league_result
  after update of status on public.games
  for each row
  when (new.league_fixture_id is not null and new.status = 'finished' and old.status is distinct from 'finished')
  execute function private.on_league_game_finished();

-- ---------------------------------------------------------------------
-- RPC pemain & pengelola
-- ---------------------------------------------------------------------
create or replace function public.create_league(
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
  p_join boolean default true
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
                              registration_until, first_round_at, round_interval_days,
                              open_before_min, grace_min, session_break_min, max_players, description)
  values (btrim(p_name), me, p_base_ms, p_inc_ms, coalesce(p_double_round_robin, false), p_schedule_mode,
          p_registration_until, p_first_round_at,
          case when p_schedule_mode = 'dated' then coalesce(p_round_interval_days, 7) end,
          p_open_before_min, p_grace_min, p_session_break_min, p_max_players,
          nullif(btrim(coalesce(p_description, '')), ''))
  returning id into new_id;

  if coalesce(p_join, true) then
    insert into public.league_members (league_id, player_id) values (new_id, me);
  end if;
  return new_id;
end;
$$;

-- Ubah jadwal/pengaturan sebelum liga dimulai
create or replace function public.update_league_schedule(
  p_league_id uuid,
  p_registration_until timestamptz,
  p_first_round_at timestamptz,
  p_round_interval_days int default null,
  p_open_before_min int default null,
  p_grace_min int default null
)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype := private.lock_league_as_manager(p_league_id);
begin
  if l.status not in ('registration', 'pairing') then
    raise exception 'LEAGUE_ALREADY_STARTED' using errcode = '22023';
  end if;
  if p_first_round_at < p_registration_until or p_first_round_at <= now() then
    raise exception 'BAD_SCHEDULE' using errcode = '22023';
  end if;
  update public.leagues
     set registration_until = p_registration_until,
         first_round_at = p_first_round_at,
         round_interval_days = case when schedule_mode = 'dated' then coalesce(p_round_interval_days, round_interval_days) end,
         open_before_min = coalesce(p_open_before_min, open_before_min),
         grace_min = coalesce(p_grace_min, grace_min)
   where id = p_league_id;
  perform private.league_assign_times(p_league_id);
end;
$$;

create or replace function public.cancel_league(p_league_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype := private.lock_league_as_manager(p_league_id);
begin
  if l.status not in ('registration', 'pairing') then
    raise exception 'LEAGUE_ALREADY_STARTED' using errcode = '22023';
  end if;
  delete from public.league_fixtures where league_id = p_league_id;
  update public.leagues set status = 'cancelled', finished_at = now() where id = p_league_id;
end;
$$;

-- Daftar sebagai peserta
create or replace function public.join_league(p_league_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  l public.leagues%rowtype;
begin
  select * into l from public.leagues where id = p_league_id for update;
  if not found then
    raise exception 'LEAGUE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if l.status <> 'registration' or now() > l.registration_until then
    raise exception 'REGISTRATION_CLOSED' using errcode = '22023';
  end if;
  if exists (select 1 from public.league_members where league_id = p_league_id and player_id = me) then
    return;
  end if;
  if (select count(*) from public.league_members where league_id = p_league_id) >= l.max_players then
    raise exception 'LEAGUE_FULL' using errcode = '22023';
  end if;
  insert into public.league_members (league_id, player_id) values (p_league_id, me);
end;
$$;

-- Batal daftar (sebelum mulai). Saat liga berjalan pakai withdraw_from_league.
create or replace function public.leave_league(p_league_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  l public.leagues%rowtype;
begin
  select * into l from public.leagues where id = p_league_id for update;
  if not found then
    raise exception 'LEAGUE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if l.status not in ('registration', 'pairing') then
    raise exception 'LEAGUE_ALREADY_STARTED' using errcode = '22023';
  end if;
  delete from public.league_members where league_id = p_league_id and player_id = me;
  if found and l.status = 'pairing' then
    perform private.league_reset_pairing(p_league_id);
  end if;
end;
$$;

-- Pengelola menambah/menghapus peserta (sebelum mulai, mengabaikan batas waktu daftar)
create or replace function public.set_league_member(p_league_id uuid, p_player_id uuid, p_member boolean)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype := private.lock_league_as_manager(p_league_id);
begin
  if l.status not in ('registration', 'pairing') then
    raise exception 'LEAGUE_ALREADY_STARTED' using errcode = '22023';
  end if;
  if p_member then
    if not exists (select 1 from public.profiles where id = p_player_id) then
      raise exception 'PLAYER_NOT_FOUND' using errcode = 'P0002';
    end if;
    if exists (select 1 from public.league_members where league_id = p_league_id and player_id = p_player_id) then
      return;
    end if;
    if (select count(*) from public.league_members where league_id = p_league_id) >= l.max_players then
      raise exception 'LEAGUE_FULL' using errcode = '22023';
    end if;
    insert into public.league_members (league_id, player_id) values (p_league_id, p_player_id);
  else
    delete from public.league_members where league_id = p_league_id and player_id = p_player_id;
    if not found then
      return;
    end if;
  end if;
  if l.status = 'pairing' then
    perform private.league_reset_pairing(p_league_id);
  end if;
end;
$$;

-- Acak urutan peserta + susun tabel Berger. Boleh diulang selama belum dipublikasikan.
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
  r int;
  i int;
  ka int;
  kb int;
  a uuid;
  b uuid;
  white_is_a boolean;
  board int;
  c int;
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

  for c in 0 .. (case when l.double_round_robin then 1 else 0 end) loop
    for r in 0 .. cycle_rounds - 1 loop
      board := 0;
      for i in 0 .. (n / 2) - 1 loop
        -- posisi 0 tetap (pemain n-1), posisi lain berotasi tiap ronde
        ka := case when i = 0 then n - 1 else (i - 1 + r) % (n - 1) end;
        kb := (n - 1 - i - 1 + r) % (n - 1);
        a := ids[ka + 1];       -- di luar jangkauan (bye) → null
        b := ids[kb + 1];
        continue when a is null or b is null;
        white_is_a := case when i = 0 then r % 2 = 0 else i % 2 = 1 end;
        if c = 1 then
          white_is_a := not white_is_a;   -- siklus kedua: warna ditukar
        end if;
        board := board + 1;
        insert into public.league_fixtures (league_id, round, board, white_id, black_id)
        values (p_league_id, c * cycle_rounds + r + 1, board,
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

-- Kunci jadwal & mulai liga
create or replace function public.publish_league(p_league_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype := private.lock_league_as_manager(p_league_id);
begin
  if l.status <> 'pairing' then
    raise exception 'NOT_PAIRED' using errcode = '22023';
  end if;
  if l.first_round_at <= now() then
    raise exception 'START_IN_PAST' using errcode = '22023';
  end if;
  update public.leagues set status = 'active', published_at = now() where id = p_league_id;
  perform private.league_tick(p_league_id);
end;
$$;

-- Hadir di room; game dimulai begitu kedua pemain hadir. Mengembalikan id game (atau null).
create or replace function public.league_checkin(p_fixture_id uuid)
returns uuid
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  f public.league_fixtures%rowtype;
begin
  select * into f from public.league_fixtures where id = p_fixture_id;
  if not found then
    raise exception 'FIXTURE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if me <> f.white_id and me <> f.black_id then
    raise exception 'NOT_PLAYER' using errcode = '42501';
  end if;
  perform private.league_tick(f.league_id);

  select * into f from public.league_fixtures where id = p_fixture_id for update;
  if f.status = 'playing' then
    return f.game_id;
  end if;
  if f.status = 'scheduled' then
    raise exception 'ROOM_NOT_OPEN' using errcode = '22023';
  end if;
  if f.status <> 'open' then
    raise exception 'FIXTURE_CLOSED' using errcode = '22023';
  end if;

  update public.league_fixtures
     set white_checkin_at = case when me = white_id then coalesce(white_checkin_at, now()) else white_checkin_at end,
         black_checkin_at = case when me = black_id then coalesce(black_checkin_at, now()) else black_checkin_at end
   where id = f.id
  returning * into f;

  if f.white_checkin_at is not null and f.black_checkin_at is not null then
    return private.league_start_game(f.id);
  end if;
  return null;
end;
$$;

-- Jadwal ulang satu pertandingan (penundaan, oleh pengelola)
create or replace function public.reschedule_fixture(p_fixture_id uuid, p_at timestamptz)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  f public.league_fixtures%rowtype;
  l public.leagues%rowtype;
begin
  select * into f from public.league_fixtures where id = p_fixture_id;
  if not found then
    raise exception 'FIXTURE_NOT_FOUND' using errcode = 'P0002';
  end if;
  l := private.lock_league_as_manager(f.league_id);
  if l.status <> 'active' then
    raise exception 'LEAGUE_NOT_ACTIVE' using errcode = '22023';
  end if;
  if f.status not in ('scheduled', 'open') or f.game_id is not null then
    raise exception 'FIXTURE_CLOSED' using errcode = '22023';
  end if;
  if p_at <= now() then
    raise exception 'BAD_SCHEDULE' using errcode = '22023';
  end if;
  update public.league_fixtures
     set scheduled_at = p_at,
         opens_at = p_at - make_interval(mins => l.open_before_min),
         status = 'scheduled',
         white_checkin_at = null,
         black_checkin_at = null
   where id = p_fixture_id;
  perform private.league_tick(f.league_id);
end;
$$;

-- Mundur saat liga berjalan (aturan FIDE): main < 50% → semua hasil dibatalkan;
-- ≥ 50% → hasil tetap, sisa pertandingan dihitung WO untuk lawan.
-- p_player_id null = diri sendiri; selain itu hanya pengelola.
create or replace function public.withdraw_from_league(p_league_id uuid, p_player_id uuid default null)
returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  target uuid := coalesce(p_player_id, me);
  l public.leagues%rowtype;
  total int;
  played int;
  outcome text;
begin
  if target <> me then
    l := private.lock_league_as_manager(p_league_id);
  else
    select * into l from public.leagues where id = p_league_id for update;
  end if;
  if l.id is null then
    raise exception 'LEAGUE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if l.status <> 'active' then
    raise exception 'LEAGUE_NOT_ACTIVE' using errcode = '22023';
  end if;
  if not exists (select 1 from public.league_members
                  where league_id = p_league_id and player_id = target and status = 'registered') then
    raise exception 'NOT_PLAYER' using errcode = '42501';
  end if;
  if exists (select 1 from public.league_fixtures
              where league_id = p_league_id and status = 'playing'
                and (white_id = target or black_id = target)) then
    raise exception 'FINISH_CURRENT_GAME' using errcode = '22023';
  end if;

  select count(*) filter (where status <> 'annulled'),
         count(*) filter (where status in ('done', 'forfeit'))
    into total, played
    from public.league_fixtures
   where league_id = p_league_id and (white_id = target or black_id = target);

  if played * 2 < total then
    update public.league_fixtures
       set status = 'annulled', finished_at = coalesce(finished_at, now())
     where league_id = p_league_id and (white_id = target or black_id = target) and status <> 'annulled';
    outcome := 'annulled';
  else
    update public.league_fixtures
       set status = 'forfeit',
           result = case when white_id = target then '0-1' else '1-0' end,
           finished_at = now()
     where league_id = p_league_id and (white_id = target or black_id = target)
       and status in ('scheduled', 'open');
    outcome := 'forfeited';
  end if;

  update public.league_members set status = 'withdrawn', withdrawn_at = now()
   where league_id = p_league_id and player_id = target;
  perform private.league_advance(p_league_id);
  return outcome;
end;
$$;

-- Jalankan detak liga (aman dipanggil siapa pun: hanya memproses yang sudah jatuh tempo)
create or replace function public.touch_league(p_league_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  perform private.require_member();
  perform private.league_tick(p_league_id);
end;
$$;

-- Ping untuk keepalive (cron GitHub) — tidak membuka data apa pun
create or replace function public.ping()
returns text
language sql stable
set search_path = ''
as $$ select 'ok'::text $$;

-- ---------------------------------------------------------------------
-- Game liga: tanpa abort & tanpa rematch; menyerah di awal = kalah
-- ---------------------------------------------------------------------
create or replace function public.abort_game(p_game_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  g public.games%rowtype;
begin
  select * into g from public.games where id = p_game_id for update;
  if not found or not (me = g.white_id or me = g.black_id) then
    raise exception 'NOT_PLAYER' using errcode = '42501';
  end if;
  if g.league_fixture_id is not null then
    raise exception 'LEAGUE_NO_ABORT' using errcode = '22023';
  end if;
  if not ((g.status = 'waiting') or (g.status = 'active' and g.ply < 2)) then
    raise exception 'CANNOT_ABORT' using errcode = '22023';
  end if;
  update public.games
     set status = 'aborted', termination = 'abort', ended_at = now(), draw_offer_by = null
   where id = g.id;
end;
$$;

create or replace function public.resign_game(p_game_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  g public.games%rowtype;
begin
  select * into g from public.games where id = p_game_id for update;
  if not found or not (me = g.white_id or me = g.black_id) then
    raise exception 'NOT_PLAYER' using errcode = '42501';
  end if;
  if g.status <> 'active' then
    raise exception 'NOT_ACTIVE' using errcode = '22023';
  end if;
  if g.ply < 2 and g.league_fixture_id is null then
    update public.games
       set status = 'aborted', termination = 'abort', ended_at = now(), draw_offer_by = null
     where id = g.id;
    return;
  end if;
  update public.games
     set status = 'finished',
         result = case when me = g.white_id then '0-1' else '1-0' end,
         termination = 'resign',
         ended_at = now(),
         draw_offer_by = null
   where id = g.id;
end;
$$;

create or replace function public.create_rematch(p_game_id uuid)
returns uuid
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  g public.games%rowtype;
  r public.games%rowtype;
  as_white boolean;
  new_id uuid;
begin
  select * into g from public.games where id = p_game_id;
  if not found or not (me = g.white_id or me = g.black_id) then
    raise exception 'NOT_PLAYER' using errcode = '42501';
  end if;
  if g.status <> 'finished' or g.white_id is null or g.black_id is null or g.league_fixture_id is not null then
    raise exception 'CANNOT_REMATCH' using errcode = '22023';
  end if;

  select * into r from public.games where rematch_of = g.id for update;
  if found then
    if r.status = 'waiting' and r.created_by <> me then
      update public.games
         set white_id = coalesce(white_id, me), black_id = coalesce(black_id, me),
             status = 'active', started_at = now()
       where id = r.id;
    end if;
    return r.id;
  end if;

  as_white := (me = g.black_id); -- tukar warna
  insert into public.games (created_by, white_id, black_id, base_ms, inc_ms, white_ms, black_ms, invite_code, rematch_of)
  values (me,
          case when as_white then me end,
          case when not as_white then me end,
          g.base_ms, g.inc_ms, g.base_ms, g.base_ms,
          private.random_code(10), g.id)
  returning id into new_id;
  return new_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Realtime: halaman liga & room mengikuti perubahan
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table public.leagues, public.league_members, public.league_fixtures;

-- ---------------------------------------------------------------------
-- Hak eksekusi
-- ---------------------------------------------------------------------
revoke execute on function private.valid_time_control(int, int)        from public, anon, authenticated;
revoke execute on function private.lock_league_as_manager(uuid)        from public, anon, authenticated;
revoke execute on function private.league_assign_times(uuid)           from public, anon, authenticated;
revoke execute on function private.league_reset_pairing(uuid)          from public, anon, authenticated;
revoke execute on function private.league_start_game(uuid)             from public, anon, authenticated;
revoke execute on function private.league_advance(uuid)                from public, anon, authenticated;
revoke execute on function private.league_tick(uuid)                   from public, anon, authenticated;
revoke execute on function private.league_tick_all()                   from public, anon, authenticated;
revoke execute on function private.on_league_game_finished()           from public, anon, authenticated;

revoke execute on function public.create_league(text, int, int, text, timestamptz, timestamptz, int, boolean, int, int, int, int, text, boolean) from public, anon;
revoke execute on function public.update_league_schedule(uuid, timestamptz, timestamptz, int, int, int) from public, anon;
revoke execute on function public.cancel_league(uuid)                  from public, anon;
revoke execute on function public.join_league(uuid)                    from public, anon;
revoke execute on function public.leave_league(uuid)                   from public, anon;
revoke execute on function public.set_league_member(uuid, uuid, boolean) from public, anon;
revoke execute on function public.generate_league_schedule(uuid)       from public, anon;
revoke execute on function public.publish_league(uuid)                 from public, anon;
revoke execute on function public.league_checkin(uuid)                 from public, anon;
revoke execute on function public.reschedule_fixture(uuid, timestamptz) from public, anon;
revoke execute on function public.withdraw_from_league(uuid, uuid)     from public, anon;
revoke execute on function public.touch_league(uuid)                   from public, anon;

grant execute on function public.create_league(text, int, int, text, timestamptz, timestamptz, int, boolean, int, int, int, int, text, boolean) to authenticated;
grant execute on function public.update_league_schedule(uuid, timestamptz, timestamptz, int, int, int) to authenticated;
grant execute on function public.cancel_league(uuid)                   to authenticated;
grant execute on function public.join_league(uuid)                     to authenticated;
grant execute on function public.leave_league(uuid)                    to authenticated;
grant execute on function public.set_league_member(uuid, uuid, boolean) to authenticated;
grant execute on function public.generate_league_schedule(uuid)        to authenticated;
grant execute on function public.publish_league(uuid)                  to authenticated;
grant execute on function public.league_checkin(uuid)                  to authenticated;
grant execute on function public.reschedule_fixture(uuid, timestamptz) to authenticated;
grant execute on function public.withdraw_from_league(uuid, uuid)      to authenticated;
grant execute on function public.touch_league(uuid)                    to authenticated;

grant execute on function public.ping() to anon, authenticated;

-- ---------------------------------------------------------------------
-- Penjadwal: detak liga tiap menit
-- ---------------------------------------------------------------------
select cron.schedule('league-tick', '* * * * *', $$select private.league_tick_all()$$);

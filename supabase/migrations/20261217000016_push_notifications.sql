-- =====================================================================
-- 0016: Notifikasi push (Web Push)
-- * private.push_subscriptions: satu baris per perangkat yang mengizinkan.
-- * private.push_outbox: antrean pesan. Trigger liga/tantangan menulis ke sini;
--   Edge Function `push-send` mengambil antrean dan mengirimnya.
-- * Pengiriman dipicu seketika lewat pg_net (setelah transaksi commit), dengan
--   cron `push-tick` tiap menit sebagai cadangan sekaligus pembuat pengingat.
-- * Alamat dan rahasia pemanggil ada di Vault (push_dispatch_url,
--   push_dispatch_secret). Bila kosong (mis. Supabase lokal), tidak ada yang dikirim.
-- * Kegagalan notifikasi TIDAK BOLEH menggagalkan liga atau game: semua trigger
--   menangkap galatnya sendiri.
-- Email tidak pernah ikut: isi pesan hanya nama tampilan, jam, dan nama liga.
-- =====================================================================

create extension if not exists pg_net;

-- ---------------------------------------------------------------------
-- Tabel (schema private: tidak terjangkau Data API)
-- ---------------------------------------------------------------------
create table private.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index push_subscriptions_user_idx on private.push_subscriptions (user_id, created_at);

create table private.push_outbox (
  id              bigint generated always as identity primary key,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  subscription_id uuid references private.push_subscriptions (id) on delete cascade, -- null = semua perangkat
  dedupe_key      text not null unique,
  title           text not null,
  body            text not null,
  url             text not null check (url like '/%' and url not like '//%'),
  tag             text not null,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null,
  claimed_at      timestamptz,
  attempts        int not null default 0,
  sent_at         timestamptz
);
create index push_outbox_pending_idx on private.push_outbox (id) where sent_at is null;
create index push_outbox_user_idx on private.push_outbox (user_id);
create index push_outbox_subscription_idx on private.push_outbox (subscription_id) where subscription_id is not null;

alter table private.push_subscriptions enable row level security;
alter table private.push_outbox        enable row level security;
revoke all on private.push_subscriptions, private.push_outbox from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Format waktu WIB
-- ---------------------------------------------------------------------
create or replace function private.wib_time(p_at timestamptz)
returns text language sql immutable set search_path = '' as $$
  select to_char(p_at at time zone 'Asia/Jakarta', 'HH24.MI');
$$;

create or replace function private.wib_day(p_at timestamptz)
returns text language sql immutable set search_path = '' as $$
  select (array['Min','Sen','Sel','Rab','Kam','Jum','Sab'])[extract(dow from d)::int + 1]
         || ' ' || extract(day from d)::int || ' '
         || (array['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'])[extract(month from d)::int]
    from (select p_at at time zone 'Asia/Jakarta' as d) t;
$$;

-- ---------------------------------------------------------------------
-- Antrean
-- ---------------------------------------------------------------------
-- Panggil Edge Function. Cukup sekali per transaksi: pg_net baru mengirim setelah commit.
create or replace function private.push_kick()
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  u text;
  s text;
begin
  if current_setting('bidak.push_kicked', true) = txid_current()::text then
    return;
  end if;
  select decrypted_secret into u from vault.decrypted_secrets where name = 'push_dispatch_url';
  select decrypted_secret into s from vault.decrypted_secrets where name = 'push_dispatch_secret';
  if u is null or s is null then
    return;
  end if;
  perform set_config('bidak.push_kicked', txid_current()::text, true);
  perform net.http_post(
    url := u,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', s),
    timeout_milliseconds := 15000);
end;
$$;

create or replace function private.push_notify(
  p_user uuid, p_key text, p_title text, p_body text, p_url text, p_tag text,
  p_expires timestamptz, p_subscription uuid default null)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  new_id bigint;
begin
  -- pemain tanpa perangkat terdaftar: tidak perlu dicatat
  if p_user is null or p_expires <= now()
     or not exists (select 1 from private.push_subscriptions where user_id = p_user) then
    return;
  end if;
  insert into private.push_outbox (user_id, subscription_id, dedupe_key, title, body, url, tag, expires_at)
  values (p_user, p_subscription, p_key, left(p_title, 80), left(p_body, 200), p_url, p_tag, p_expires)
  on conflict (dedupe_key) do nothing
  returning id into new_id;
  if new_id is not null then
    perform private.push_kick();
  end if;
end;
$$;

create or replace function private.player_name(p_id uuid)
returns text
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select left(display_name, 40) from public.profiles where id = p_id), 'Lawan');
$$;

-- ---------------------------------------------------------------------
-- RPC untuk browser
-- ---------------------------------------------------------------------
-- Daftarkan perangkat ini. Mengembalikan true bila perangkat baru (pesan percobaan dikirim).
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns boolean
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  old_user uuid;
  sid uuid;
begin
  -- hanya layanan push resmi: Edge Function tidak boleh bisa diarahkan ke alamat lain
  if p_endpoint is null or char_length(p_endpoint) > 1000
     or p_endpoint !~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)/'
     or coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{80,100}$'
     or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{16,40}$' then
    raise exception 'BAD_SUBSCRIPTION' using errcode = '22023';
  end if;

  select user_id into old_user from private.push_subscriptions where endpoint = p_endpoint for update;
  insert into private.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (me, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
     set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth
  returning id into sid;

  if old_user is not distinct from me then
    return false;
  end if;

  -- perangkat berpindah akun: pesan lama untuk pemilik sebelumnya tidak boleh ikut
  delete from private.push_outbox where subscription_id = sid and user_id <> me;
  -- paling banyak 10 perangkat per pemain
  delete from private.push_subscriptions
   where user_id = me and id in (
     select id from private.push_subscriptions where user_id = me and id <> sid
      order by created_at desc offset 9);

  perform private.push_notify(
    me, 'welcome:' || sid || ':' || extract(epoch from clock_timestamp())::bigint,
    'Notifikasi aktif', 'Anda akan diberi tahu saat room liga dibuka dan saat lawan menunggu.',
    '/', 'welcome', now() + interval '10 minutes', sid);
  return true;
end;
$$;

create or replace function public.delete_push_subscription(p_endpoint text)
returns void
language sql volatile security definer
set search_path = ''
as $$
  delete from private.push_subscriptions where endpoint = p_endpoint and user_id = (select auth.uid());
$$;

-- ---------------------------------------------------------------------
-- RPC untuk Edge Function push-send (service_role saja)
-- ---------------------------------------------------------------------
create or replace function public.claim_push_batch(p_limit int default 20)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  res jsonb;
begin
  with picked as (
    select id from private.push_outbox
     where sent_at is null and expires_at > now() and attempts < 3
       and (claimed_at is null or claimed_at < now() - interval '90 seconds')
     order by id
     limit greatest(1, least(p_limit, 50))
       for update skip locked
  ), claimed as (
    update private.push_outbox o
       set claimed_at = now(), attempts = attempts + 1
      from picked where o.id = picked.id
    returning o.*
  )
  select jsonb_agg(jsonb_build_object(
           'id', c.id, 'title', c.title, 'body', c.body, 'url', c.url, 'tag', c.tag,
           'ttl', greatest(1, extract(epoch from c.expires_at - now())::int),
           'devices', (select coalesce(jsonb_agg(jsonb_build_object(
                                'id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
                         from private.push_subscriptions s
                        where s.user_id = c.user_id
                          and (c.subscription_id is null or s.id = c.subscription_id))) order by c.id)
    into res
    from claimed c;
  return coalesce(res, '[]'::jsonb);
end;
$$;

create or replace function public.finish_push_batch(p_sent bigint[], p_ok uuid[], p_gone uuid[])
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  update private.push_outbox set sent_at = now() where id = any (p_sent);
  update private.push_subscriptions set last_ok_at = now() where id = any (p_ok);
  delete from private.push_subscriptions where id = any (p_gone); -- izin dicabut / aplikasi dihapus (404/410)
end;
$$;

-- ---------------------------------------------------------------------
-- Kejadian: room liga
-- ---------------------------------------------------------------------
create or replace function private.on_fixture_push()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype;
  wn text;
  bn text;
  k text;
  lim timestamptz;
  info text;
begin
  select * into l from public.leagues where id = new.league_id;
  if l.status <> 'active' then
    return null;
  end if;
  wn := private.player_name(new.white_id);
  bn := private.player_name(new.black_id);
  k := new.id || ':' || coalesce(extract(epoch from new.scheduled_at)::bigint::text, '-');
  lim := new.scheduled_at + make_interval(mins => l.grace_min);

  if new.status = 'open' and old.status <> 'open' then
    info := format('%s, ronde %s. Mulai %s, tekan Hadir paling lambat %s agar tidak kalah WO.',
                   left(l.name, 50), new.round, private.wib_time(new.scheduled_at), private.wib_time(lim));
    perform private.push_notify(new.white_id, 'open:' || k || ':w', 'Room dibuka: vs ' || bn, info,
                                '/match/' || new.id, 'fixture-' || new.id, lim);
    perform private.push_notify(new.black_id, 'open:' || k || ':b', 'Room dibuka: vs ' || wn, info,
                                '/match/' || new.id, 'fixture-' || new.id, lim);

  elsif new.status = 'open' and old.status = 'open'
        and (new.white_checkin_at is null) <> (new.black_checkin_at is null)
        and (old.white_checkin_at is distinct from new.white_checkin_at
             or old.black_checkin_at is distinct from new.black_checkin_at) then
    -- satu pemain hadir → beri tahu yang belum
    info := format('Room ronde %s menunggu Anda. Tekan Hadir paling lambat %s.', new.round, private.wib_time(lim));
    if new.white_checkin_at is null then
      perform private.push_notify(new.white_id, 'wait:' || k || ':w', bn || ' sudah hadir', info,
                                  '/match/' || new.id, 'fixture-' || new.id, lim);
    else
      perform private.push_notify(new.black_id, 'wait:' || k || ':b', wn || ' sudah hadir', info,
                                  '/match/' || new.id, 'fixture-' || new.id, lim);
    end if;

  elsif new.status = 'playing' and old.status <> 'playing' and new.game_id is not null then
    -- pemain yang hadir lebih dulu mungkin sudah menutup halaman; langkah pertama dibatasi 2 menit
    info := 'Langkah pertama paling lambat 2 menit, atau kalah.';
    if new.white_checkin_at <= new.black_checkin_at then
      perform private.push_notify(new.white_id, 'start:' || new.id || ':w', 'Game dimulai: vs ' || bn,
                                  'Anda memegang Putih. ' || info, '/game/' || new.game_id,
                                  'fixture-' || new.id, now() + interval '4 minutes');
    else
      perform private.push_notify(new.black_id, 'start:' || new.id || ':b', 'Game dimulai: vs ' || wn,
                                  'Anda memegang Hitam. ' || info, '/game/' || new.game_id,
                                  'fixture-' || new.id, now() + interval '4 minutes');
    end if;

  elsif new.status = 'scheduled' and new.scheduled_at is not null
        and new.scheduled_at is distinct from old.scheduled_at then
    -- pengelola mengubah jam (detak liga hanya pernah mengosongkan jam)
    info := format('%s, ronde %s: %s pukul %s WIB.', left(l.name, 50), new.round,
                   private.wib_day(new.scheduled_at), private.wib_time(new.scheduled_at));
    perform private.push_notify(new.white_id, 'resched:' || k || ':w', 'Jam diubah: vs ' || bn, info,
                                '/match/' || new.id, 'fixture-' || new.id, new.scheduled_at);
    perform private.push_notify(new.black_id, 'resched:' || k || ':b', 'Jam diubah: vs ' || wn, info,
                                '/match/' || new.id, 'fixture-' || new.id, new.scheduled_at);
  end if;
  return null;
exception when others then
  raise warning 'push fixture %: %', new.id, sqlerrm;
  return null;
end;
$$;

create trigger league_fixtures_push
  after update on public.league_fixtures
  for each row
  when (old.status is distinct from new.status
        or old.scheduled_at is distinct from new.scheduled_at
        or old.white_checkin_at is distinct from new.white_checkin_at
        or old.black_checkin_at is distinct from new.black_checkin_at)
  execute function private.on_fixture_push();

-- ---------------------------------------------------------------------
-- Kejadian: jadwal liga dipublikasikan
-- ---------------------------------------------------------------------
create or replace function private.on_league_published_push()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  m record;
  f public.league_fixtures%rowtype;
  starts timestamptz;
begin
  for m in select player_id from public.league_members where league_id = new.id and status = 'registered' loop
    select * into f from public.league_fixtures
     where league_id = new.id and (white_id = m.player_id or black_id = m.player_id)
     order by round limit 1;
    continue when not found;
    starts := coalesce(f.scheduled_at, f.chain_after, new.first_round_at);
    perform private.push_notify(
      m.player_id, 'publish:' || new.id || ':' || m.player_id,
      'Jadwal terbit: ' || left(new.name, 50),
      format('Game pertama Anda vs %s, %s pukul %s WIB.',
             private.player_name(case when f.white_id = m.player_id then f.black_id else f.white_id end),
             private.wib_day(starts), private.wib_time(starts)),
      '/league/' || new.id, 'league-' || new.id, greatest(starts, now() + interval '1 hour'));
  end loop;
  return null;
exception when others then
  raise warning 'push league %: %', new.id, sqlerrm;
  return null;
end;
$$;

create trigger leagues_published_push
  after update of status on public.leagues
  for each row
  when (old.status = 'pairing' and new.status = 'active')
  execute function private.on_league_published_push();

-- ---------------------------------------------------------------------
-- Kejadian: tantangan diterima
-- ---------------------------------------------------------------------
create or replace function private.on_challenge_accepted_push()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.created_by in (new.white_id, new.black_id) then
    perform private.push_notify(
      new.created_by, 'accept:' || new.id,
      private.player_name(case when new.white_id = new.created_by then new.black_id else new.white_id end)
        || ' menerima tantangan Anda',
      'Game sudah dimulai. Buka papan untuk bermain.',
      '/game/' || new.id, 'game-' || new.id, now() + interval '10 minutes');
  end if;
  return null;
exception when others then
  raise warning 'push challenge %: %', new.id, sqlerrm;
  return null;
end;
$$;

create trigger games_challenge_accepted_push
  after update of status on public.games
  for each row
  when (old.status = 'waiting' and new.status = 'active' and new.league_fixture_id is null)
  execute function private.on_challenge_accepted_push();

-- ---------------------------------------------------------------------
-- Detak tiap menit: pengingat + kirim ulang yang tertinggal
-- (terpisah dari league-tick supaya liga tidak bergantung pada notifikasi)
-- ---------------------------------------------------------------------
create or replace function private.push_tick()
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  r record;
begin
  -- 1) ± 1 jam sebelum game pertama malam itu
  for r in
    select p.player_id, f.id, f.league_id, f.scheduled_at, l.name,
           case when f.white_id = p.player_id then f.black_id else f.white_id end as opponent,
           (select count(*) from public.league_fixtures x
             where x.league_id = f.league_id and x.status = 'scheduled'
               and (x.white_id = p.player_id or x.black_id = p.player_id)
               and coalesce(x.scheduled_at, x.chain_after) >= f.scheduled_at
               and coalesce(x.scheduled_at, x.chain_after) < f.scheduled_at + interval '12 hours') as games
      from public.league_fixtures f
      join public.leagues l on l.id = f.league_id and l.status = 'active'
      cross join lateral (values (f.white_id), (f.black_id)) p(player_id)
     where f.status = 'scheduled' and f.scheduled_at > now()
       and f.scheduled_at <= now() + interval '60 minutes'
       and f.opens_at > now() + interval '5 minutes'
     order by f.scheduled_at
  loop
    perform private.push_notify(
      r.player_id,
      -- satu pengingat per pemain per malam
      'soon:' || r.league_id || ':' || r.player_id || ':' || ((r.scheduled_at - interval '12 hours') at time zone 'Asia/Jakarta')::date,
      format('Liga mulai pukul %s WIB', private.wib_time(r.scheduled_at)),
      format('%s: %s game untuk Anda. Lawan pertama %s.', left(r.name, 50), r.games, private.player_name(r.opponent)),
      '/match/' || r.id, 'fixture-' || r.id, r.scheduled_at);
  end loop;

  -- 2) jam mulai lewat dan belum hadir
  for r in
    select p.player_id, f.id, f.scheduled_at, f.scheduled_at + make_interval(mins => l.grace_min) as lim,
           case when f.white_id = p.player_id then f.black_id else f.white_id end as opponent
      from public.league_fixtures f
      join public.leagues l on l.id = f.league_id and l.status = 'active'
      cross join lateral (values (f.white_id, f.white_checkin_at), (f.black_id, f.black_checkin_at)) p(player_id, checkin)
     where f.status = 'open' and f.game_id is null and f.scheduled_at <= now() and p.checkin is null
  loop
    perform private.push_notify(
      r.player_id, 'late:' || r.id || ':' || r.player_id || ':' || extract(epoch from r.scheduled_at)::bigint,
      'Anda belum hadir: vs ' || private.player_name(r.opponent),
      format('Room ditutup pukul %s. Masuk sekarang agar tidak kalah WO.', private.wib_time(r.lim)),
      '/match/' || r.id, 'fixture-' || r.id, r.lim);
  end loop;

  -- 3) kirim ulang yang gagal atau belum terambil
  if exists (select 1 from private.push_outbox
              where sent_at is null and expires_at > now() and attempts < 3
                and (claimed_at is null or claimed_at < now() - interval '90 seconds')) then
    perform private.push_kick();
  end if;

  -- 4) riwayat antrean disimpan 7 hari (kunci dedupe tidak dibutuhkan lebih lama)
  delete from private.push_outbox where created_at < now() - interval '7 days';
end;
$$;

-- ---------------------------------------------------------------------
-- Hak akses
-- ---------------------------------------------------------------------
revoke execute on function private.wib_time(timestamptz)        from public, anon, authenticated;
revoke execute on function private.wib_day(timestamptz)         from public, anon, authenticated;
revoke execute on function private.push_kick()                  from public, anon, authenticated;
revoke execute on function private.push_notify(uuid, text, text, text, text, text, timestamptz, uuid) from public, anon, authenticated;
revoke execute on function private.player_name(uuid)            from public, anon, authenticated;
revoke execute on function private.on_fixture_push()            from public, anon, authenticated;
revoke execute on function private.on_league_published_push()   from public, anon, authenticated;
revoke execute on function private.on_challenge_accepted_push() from public, anon, authenticated;
revoke execute on function private.push_tick()                  from public, anon, authenticated;

revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
revoke execute on function public.delete_push_subscription(text)           from public, anon;
grant  execute on function public.save_push_subscription(text, text, text) to authenticated;
grant  execute on function public.delete_push_subscription(text)           to authenticated;

revoke execute on function public.claim_push_batch(int)                       from public, anon, authenticated;
revoke execute on function public.finish_push_batch(bigint[], uuid[], uuid[]) from public, anon, authenticated;
grant  execute on function public.claim_push_batch(int)                       to service_role;
grant  execute on function public.finish_push_batch(bigint[], uuid[], uuid[]) to service_role;

select cron.schedule('push-tick', '* * * * *', 'select private.push_tick()');

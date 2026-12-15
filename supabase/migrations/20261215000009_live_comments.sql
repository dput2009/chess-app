-- =====================================================================
-- 0009: Tautan undangan berlaku 1 jam + komentar live untuk penonton
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Tantangan (= tautan undangan untuk 1 game) berlaku 1 jam
-- ---------------------------------------------------------------------
alter table public.games drop constraint games_termination_check;
alter table public.games add constraint games_termination_check check (termination in (
  'checkmate', 'resign', 'timeout', 'stalemate', 'threefold',
  'fifty_moves', 'insufficient_material', 'agreement', 'abort', 'forfeit', 'expired'));

create or replace function private.challenge_ttl()
returns interval
language sql immutable
set search_path = ''
as $$ select interval '1 hour' $$;

create or replace function private.expire_challenges()
returns int
language plpgsql volatile security definer
set search_path = ''
as $$
declare n int;
begin
  update public.games
     set status = 'aborted', termination = 'expired', ended_at = now()
   where status = 'waiting' and created_at < now() - private.challenge_ttl();
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function private.expire_challenges() from public, anon, authenticated;

create or replace function public.join_challenge(p_code text)
returns uuid
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  g public.games%rowtype;
  orig public.games%rowtype;
begin
  select * into g from public.games where invite_code = p_code for update;
  if not found then
    raise exception 'CHALLENGE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if me = g.white_id or me = g.black_id then
    return g.id; -- pembuat/pemain membuka tautannya sendiri
  end if;
  if g.status = 'waiting' and g.created_at < now() - private.challenge_ttl() then
    raise exception 'CHALLENGE_EXPIRED' using errcode = '22023';
  end if;
  if g.status <> 'waiting' then
    raise exception 'CHALLENGE_TAKEN' using errcode = '22023';
  end if;
  if g.rematch_of is not null then
    select * into orig from public.games where id = g.rematch_of;
    if not (me = orig.white_id or me = orig.black_id) then
      raise exception 'REMATCH_NOT_FOR_YOU' using errcode = '42501';
    end if;
  end if;

  update public.games
     set white_id = coalesce(white_id, me),
         black_id = coalesce(black_id, me),
         status = 'active',
         started_at = now()
   where id = g.id;
  return g.id;
end;
$$;

-- Undangan akun baru lewat tantangan juga hanya berlaku 1 jam
create or replace function public.redeem_invite(p_kind text, p_ref text default null)
returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me      uuid := auth.uid();
  st      text;
  mail    text;
  inviter uuid;
  ok      boolean := false;
begin
  if me is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  select p.status, p.email into st, mail from public.profiles p where p.id = me;
  if st is null then
    raise exception 'NO_PROFILE';
  end if;
  if st <> 'pending' then
    return st;
  end if;

  if p_kind = 'challenge' and p_ref ~ '^[A-Za-z0-9]{6,32}$' then
    select g.created_by into inviter
      from public.games g
      join public.profiles p on p.id = g.created_by and p.status = 'active'
     where g.invite_code = p_ref and g.status = 'waiting'
       and g.created_at >= now() - private.challenge_ttl();
    ok := inviter is not null;
  elsif p_kind = 'league' and p_ref ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select l.created_by into inviter
      from public.leagues l
      join public.profiles p on p.id = l.created_by and p.status = 'active'
     where l.id = p_ref::uuid and l.status = 'registration';
    ok := inviter is not null;
  elsif p_kind = 'check' then
    ok := private.signup_mode() = 'open'
          or exists (select 1 from public.allowed_emails a where a.email = mail);
  end if;

  if not ok then
    return 'pending';
  end if;
  perform private.activate_member(me, inviter);
  return 'active';
end;
$$;

select cron.schedule('challenge-expiry', '*/5 * * * *', $$select private.expire_challenges()$$);

-- ---------------------------------------------------------------------
-- 2) Komentar live
-- ---------------------------------------------------------------------
alter table public.games add column comments_enabled boolean not null default true;

create table public.game_comments (
  id         bigint generated always as identity primary key,
  game_id    uuid not null references public.games (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
create index game_comments_game_idx on public.game_comments (game_id, id);
create index game_comments_author_idx on public.game_comments (author_id, created_at desc);

alter table public.game_comments enable row level security;
revoke all on public.game_comments from anon, authenticated;
grant select on public.game_comments to authenticated;
create policy "anggota baca komentar" on public.game_comments
  for select to authenticated
  using ((select private.is_member()));

-- Boleh mengatur komentar game: pembuat game, pengelola liga (game liga), atau admin.
create or replace function private.can_moderate_game(p_game_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.games g
      left join public.league_fixtures f on f.id = g.league_fixture_id
      left join public.leagues l on l.id = f.league_id
     where g.id = p_game_id
       and (g.created_by = (select auth.uid()) or l.created_by = (select auth.uid()))
  ) or private.is_admin();
$$;
revoke execute on function private.can_moderate_game(uuid) from public, anon;
grant  execute on function private.can_moderate_game(uuid) to authenticated;

create or replace function public.set_game_comments(p_game_id uuid, p_enabled boolean)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  perform private.require_member();
  if not private.can_moderate_game(p_game_id) then
    raise exception 'NOT_GAME_OWNER' using errcode = '42501';
  end if;
  update public.games set comments_enabled = coalesce(p_enabled, true) where id = p_game_id;
end;
$$;

create or replace function public.post_comment(p_game_id uuid, p_body text)
returns bigint
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me   uuid := private.require_member();
  body text := regexp_replace(trim(coalesce(p_body, '')), '\s+', ' ', 'g');
  g    public.games%rowtype;
  new_id bigint;
begin
  if char_length(body) not between 1 and 300 then
    raise exception 'BAD_COMMENT';
  end if;
  select * into g from public.games where id = p_game_id;
  if not found then
    raise exception 'GAME_NOT_FOUND' using errcode = 'P0002';
  end if;
  if g.status not in ('active', 'finished') then
    raise exception 'COMMENTS_CLOSED';
  end if;
  if not g.comments_enabled then
    raise exception 'COMMENTS_DISABLED';
  end if;
  if exists (select 1 from public.game_comments c
              where c.author_id = me and c.created_at > now() - interval '2 seconds') then
    raise exception 'COMMENT_TOO_FAST';
  end if;
  insert into public.game_comments (game_id, author_id, body) values (p_game_id, me, body)
  returning id into new_id;
  return new_id;
end;
$$;

-- Hapus komentar: penulisnya sendiri, atau pembuat game / pengelola liga / admin.
create or replace function public.delete_comment(p_id bigint)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  c  public.game_comments%rowtype;
begin
  select * into c from public.game_comments where id = p_id;
  if not found then
    return;
  end if;
  if c.author_id <> me and not private.can_moderate_game(c.game_id) then
    raise exception 'NOT_GAME_OWNER' using errcode = '42501';
  end if;
  delete from public.game_comments where id = p_id;
end;
$$;

revoke execute on function public.set_game_comments(uuid, boolean) from public, anon;
revoke execute on function public.post_comment(uuid, text)         from public, anon;
revoke execute on function public.delete_comment(bigint)           from public, anon;
grant  execute on function public.set_game_comments(uuid, boolean) to authenticated;
grant  execute on function public.post_comment(uuid, text)         to authenticated;
grant  execute on function public.delete_comment(bigint)           to authenticated;

alter publication supabase_realtime add table public.game_comments;

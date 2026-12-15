-- =====================================================================
-- 0005: Game online (tantang teman)
-- * RPC untuk pemain (authenticated): buat/terima/batal tantangan, menyerah,
--   tawaran remis, rematch. Tidak ada takeback/undo — sengaja.
-- * apply_move hanya untuk service_role (dipanggil Edge Function `game-move`
--   setelah langkah divalidasi chess.js dan jam dihitung di server).
-- =====================================================================

create unique index games_rematch_of_uidx on public.games (rematch_of) where rematch_of is not null;

-- Kode undangan acak (tanpa karakter ambigu)
create or replace function private.random_code(n int)
returns text
language sql volatile
set search_path = ''
as $$
  select string_agg(
    substr(a, 1 + floor(random() * length(a))::int, 1), '')
  from (select 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'::text as a) s,
       generate_series(1, n);
$$;

create or replace function private.require_member()
returns uuid
language plpgsql stable security definer
set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then
    raise exception 'NOT_MEMBER' using errcode = '42501';
  end if;
  return me;
end;
$$;

-- ---------------------------------------------------------------------
-- Buat tantangan → game 'waiting' dengan kode undangan
-- ---------------------------------------------------------------------
create or replace function public.create_challenge(p_base_ms int, p_inc_ms int, p_color text default 'random')
returns uuid
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  as_white boolean;
  new_id uuid;
begin
  if p_color not in ('white', 'black', 'random') then
    raise exception 'BAD_COLOR' using errcode = '22023';
  end if;
  if (p_base_ms, p_inc_ms) not in ((180000, 2000), (300000, 3000), (600000, 5000), (900000, 10000), (1800000, 0)) then
    raise exception 'BAD_TIME_CONTROL' using errcode = '22023';
  end if;
  if (select count(*) from public.games where created_by = me and status = 'waiting') >= 5 then
    raise exception 'TOO_MANY_OPEN_CHALLENGES' using errcode = '22023';
  end if;

  as_white := case p_color when 'white' then true when 'black' then false else random() < 0.5 end;

  insert into public.games (created_by, white_id, black_id, base_ms, inc_ms, white_ms, black_ms, invite_code)
  values (me,
          case when as_white then me end,
          case when not as_white then me end,
          p_base_ms, p_inc_ms, p_base_ms, p_base_ms,
          private.random_code(10))
  returning id into new_id;
  return new_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Terima tantangan (via kode undangan)
-- ---------------------------------------------------------------------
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

-- ---------------------------------------------------------------------
-- Batalkan: tantangan yang belum diterima, atau game sebelum kedua pemain melangkah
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
  if not ((g.status = 'waiting') or (g.status = 'active' and g.ply < 2)) then
    raise exception 'CANNOT_ABORT' using errcode = '22023';
  end if;
  update public.games
     set status = 'aborted', termination = 'abort', ended_at = now(), draw_offer_by = null
   where id = g.id;
end;
$$;

-- ---------------------------------------------------------------------
-- Menyerah (sebelum kedua pemain melangkah → dianggap batal)
-- ---------------------------------------------------------------------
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
  if g.ply < 2 then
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

-- ---------------------------------------------------------------------
-- Tawarkan remis; bila lawan sudah menawarkan → otomatis diterima
-- ---------------------------------------------------------------------
create or replace function public.offer_draw(p_game_id uuid)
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
  if g.status <> 'active' or g.ply < 2 then
    raise exception 'CANNOT_OFFER_DRAW' using errcode = '22023';
  end if;
  if g.draw_offer_by is not null and g.draw_offer_by <> me then
    update public.games
       set status = 'finished', result = '1/2-1/2', termination = 'agreement',
           ended_at = now(), draw_offer_by = null
     where id = g.id;
  elsif g.draw_offer_by is null then
    update public.games set draw_offer_by = me where id = g.id;
  end if;
end;
$$;

create or replace function public.decline_draw(p_game_id uuid)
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
  if g.draw_offer_by is not null and g.draw_offer_by <> me then
    update public.games set draw_offer_by = null where id = g.id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Rematch: buat tantangan baru dengan warna ditukar; bila lawan sudah
-- menawarkan rematch → langsung diterima.
-- ---------------------------------------------------------------------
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
  if g.status <> 'finished' or g.white_id is null or g.black_id is null then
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
-- Simpan langkah tervalidasi (HANYA service_role / Edge Function)
-- Atomik: update games (optimistic lock pada ply) + insert moves.
-- ---------------------------------------------------------------------
create or replace function public.apply_move(
  p_game_id uuid,
  p_expected_ply int,
  p_mover uuid,
  p_uci text,
  p_san text,
  p_fen text,
  p_pgn text,
  p_white_ms int,
  p_black_ms int,
  p_think_ms int,
  p_moved_at timestamptz,
  p_result text default null,
  p_termination text default null
)
returns boolean
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  update public.games
     set fen = p_fen,
         pgn = p_pgn,
         ply = ply + 1,
         white_ms = p_white_ms,
         black_ms = p_black_ms,
         last_move_at = p_moved_at,
         draw_offer_by = case when draw_offer_by = p_mover then draw_offer_by else null end,
         status = case when p_result is null then status else 'finished' end,
         result = p_result,
         termination = p_termination,
         ended_at = case when p_result is null then null else p_moved_at end
   where id = p_game_id and ply = p_expected_ply and status = 'active';
  if not found then
    return false;
  end if;

  insert into public.moves (game_id, ply, uci, san, fen_after, white_ms, black_ms, think_ms, created_at)
  values (p_game_id, p_expected_ply + 1, p_uci, p_san, p_fen, p_white_ms, p_black_ms, greatest(p_think_ms, 0), p_moved_at);
  return true;
end;
$$;

-- ---------------------------------------------------------------------
-- Hak eksekusi
-- ---------------------------------------------------------------------
revoke execute on function private.random_code(int)  from public, anon, authenticated;
revoke execute on function private.require_member()  from public, anon;
grant  execute on function private.require_member()  to authenticated;

revoke execute on function public.create_challenge(int, int, text) from public, anon;
revoke execute on function public.join_challenge(text)            from public, anon;
revoke execute on function public.abort_game(uuid)                from public, anon;
revoke execute on function public.resign_game(uuid)               from public, anon;
revoke execute on function public.offer_draw(uuid)                from public, anon;
revoke execute on function public.decline_draw(uuid)              from public, anon;
revoke execute on function public.create_rematch(uuid)            from public, anon;
grant  execute on function public.create_challenge(int, int, text) to authenticated;
grant  execute on function public.join_challenge(text)            to authenticated;
grant  execute on function public.abort_game(uuid)                to authenticated;
grant  execute on function public.resign_game(uuid)               to authenticated;
grant  execute on function public.offer_draw(uuid)                to authenticated;
grant  execute on function public.decline_draw(uuid)              to authenticated;
grant  execute on function public.create_rematch(uuid)            to authenticated;

revoke execute on function public.apply_move(uuid, int, uuid, text, text, text, text, int, int, int, timestamptz, text, text)
  from public, anon, authenticated;
grant execute on function public.apply_move(uuid, int, uuid, text, text, text, text, int, int, int, timestamptz, text, text)
  to service_role;

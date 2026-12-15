-- Game liga: komentar live mati secara bawaan, dan hanya pengelola liga / admin yang bisa menyalakannya.
-- (Game liga dibuat sistem dengan created_by = pemain putih, jadi "pembuat game" tidak boleh berlaku di liga.)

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
                            started_at, league_fixture_id, comments_enabled)
  values (f.white_id, f.white_id, f.black_id, 'active', l.base_ms, l.inc_ms, l.base_ms, l.base_ms,
          now(), f.id, false)
  returning id into new_id;
  update public.league_fixtures set game_id = new_id, status = 'playing' where id = f.id;
  return new_id;
end;
$$;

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
       and (select auth.uid()) = case when g.league_fixture_id is null then g.created_by else l.created_by end
  ) or private.is_admin();
$$;

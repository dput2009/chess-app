-- Analisis game (akurasi). Yang disimpan hanya evaluasi engine per posisi; akurasi dihitung dari situ,
-- jadi angka akurasi tidak bisa dikirim terpisah dari evaluasinya.
--
-- Evaluasi dihitung di browser, sehingga server TIDAK bisa menjamin kebenarannya. Penangkalnya: pengaturan
-- engine tetap dan deterministik, jadi siapa pun bisa menghitung ulang dan membandingkan.

create table public.game_analysis (
  id              bigint generated always as identity primary key,
  game_id         uuid unique references public.games (id)         on delete cascade,
  offline_game_id uuid unique references public.offline_games (id) on delete cascade,
  engine          text not null,
  depth           int  not null,
  evals           jsonb not null,
  analyzed_by     uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  constraint game_analysis_one_game check (num_nonnulls(game_id, offline_game_id) = 1)
);
create index game_analysis_analyzed_by_idx on public.game_analysis (analyzed_by);

-- Tidak ada akses langsung: baca dan tulis hanya lewat RPC di bawah.
alter table public.game_analysis enable row level security;
revoke all on public.game_analysis from anon, authenticated;

-- Siapa boleh melihat: pemain game itu, semua anggota liga bila game liga, atau admin. Game offline: pemiliknya.
create or replace function private.can_view_analysis(p_kind text, p_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select case p_kind
    when 'offline' then exists (
      select 1 from public.offline_games o where o.id = p_id and o.player_id = (select auth.uid()))
    when 'online' then private.is_admin() or exists (
      select 1
        from public.games g
        left join public.league_fixtures f on f.id = g.league_fixture_id
        left join public.leagues l on l.id = f.league_id
       where g.id = p_id
         and ((select auth.uid()) in (g.white_id, g.black_id, l.created_by)
              or exists (select 1 from public.league_members m
                          where m.league_id = f.league_id and m.player_id = (select auth.uid()))))
    else false
  end;
$$;
revoke execute on function private.can_view_analysis(text, uuid) from public, anon, authenticated;

-- Analisis tersimpan boleh ditimpa pengelola liga atau admin saja (bila terbukti berbeda saat dihitung ulang).
create or replace function private.can_replace_analysis(p_kind text, p_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.is_admin() or (p_kind = 'online' and exists (
    select 1
      from public.games g
      join public.league_fixtures f on f.id = g.league_fixture_id
      join public.leagues l on l.id = f.league_id
     where g.id = p_id and l.created_by = (select auth.uid())));
$$;
revoke execute on function private.can_replace_analysis(text, uuid) from public, anon, authenticated;

-- Satu posisi: [cp | null, mate | null, "uci" | null], tepat satu dari cp/mate terisi.
create or replace function private.valid_eval(e jsonb)
returns boolean
language sql immutable
set search_path = ''
as $$
  select case when jsonb_typeof(e) <> 'array' or jsonb_array_length(e) <> 3 then false
    else num_nonnulls(e ->> 0, e ->> 1) = 1
     and (e ->> 0 is null or (jsonb_typeof(e -> 0) = 'number' and (e ->> 0) ~ '^-?[0-9]{1,5}$'))
     and (e ->> 1 is null or (jsonb_typeof(e -> 1) = 'number' and (e ->> 1) ~ '^-?[1-9][0-9]{0,2}$'))
     and (e ->> 2 is null or (jsonb_typeof(e -> 2) = 'string' and (e ->> 2) ~ '^[a-h][1-8][a-h][1-8][qrbn]?$'))
    end;
$$;
revoke execute on function private.valid_eval(jsonb) from public, anon, authenticated;

create or replace function public.get_game_analysis(p_kind text, p_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  a public.game_analysis%rowtype;
begin
  perform private.require_member();
  if not private.can_view_analysis(p_kind, p_id) then
    return jsonb_build_object('allowed', false);
  end if;
  select * into a from public.game_analysis g
   where case when p_kind = 'offline' then g.offline_game_id = p_id else g.game_id = p_id end;
  return jsonb_build_object(
    'allowed', true,
    'can_replace', private.can_replace_analysis(p_kind, p_id),
    'evals', a.evals,
    'analyzed_by', (select p.display_name from public.profiles p where p.id = a.analyzed_by),
    'created_at', a.created_at);
end;
$$;

-- Simpan analisis game yang SUDAH selesai. Penyimpan pertama menang; hasil: 'saved' | 'replaced' | 'exists'.
create or replace function public.save_game_analysis(p_kind text, p_id uuid, p_engine text, p_depth int, p_evals jsonb)
returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  plies int;
  n int;
begin
  if not private.can_view_analysis(p_kind, p_id) then
    raise exception 'ANALYSIS_NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_kind = 'offline' then
    select o.ply_count into plies from public.offline_games o where o.id = p_id;
  else
    select g.ply into plies from public.games g where g.id = p_id and g.status = 'finished';
    if not found then
      raise exception 'GAME_NOT_FINISHED' using errcode = '22023';
    end if;
  end if;
  if p_engine is distinct from 'stockfish-19-lite' or p_depth is distinct from 14
     or jsonb_typeof(p_evals) is distinct from 'array'
     or plies < 4 or jsonb_array_length(p_evals) <> plies + 1
     or exists (select 1 from jsonb_array_elements(p_evals) e where not private.valid_eval(e)) then
    raise exception 'BAD_ANALYSIS' using errcode = '22023';
  end if;

  insert into public.game_analysis (game_id, offline_game_id, engine, depth, evals, analyzed_by)
  values (case when p_kind = 'online' then p_id end, case when p_kind = 'offline' then p_id end,
          p_engine, p_depth, p_evals, me)
  on conflict do nothing;
  get diagnostics n = row_count;
  if n = 1 then
    return 'saved';
  end if;
  if not private.can_replace_analysis(p_kind, p_id) then
    return 'exists';
  end if;
  update public.game_analysis g
     set engine = p_engine, depth = p_depth, evals = p_evals, analyzed_by = me, created_at = now()
   where case when p_kind = 'offline' then g.offline_game_id = p_id else g.game_id = p_id end;
  return 'replaced';
end;
$$;

revoke execute on function public.get_game_analysis(text, uuid) from public, anon;
revoke execute on function public.save_game_analysis(text, uuid, text, int, jsonb) from public, anon;
grant  execute on function public.get_game_analysis(text, uuid) to authenticated;
grant  execute on function public.save_game_analysis(text, uuid, text, int, jsonb) to authenticated;

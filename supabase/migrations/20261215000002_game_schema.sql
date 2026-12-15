-- =====================================================================
-- 0002: Skema game online, game vs AI, dan liga
-- Prinsip: client HANYA boleh membaca. Semua penulisan lewat Edge Function
-- (service role) atau fungsi RPC security definer (ditambahkan di fase F3/F4).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Liga
-- ---------------------------------------------------------------------
create table public.leagues (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null check (char_length(name) between 3 and 60),
  created_by         uuid not null references public.profiles (id),
  base_ms            int  not null check (base_ms between 180000 and 10800000),
  inc_ms             int  not null default 0 check (inc_ms between 0 and 180000),
  double_round_robin boolean not null default false,
  round_days         int  not null default 7 check (round_days between 1 and 60),
  status             text not null default 'draft' check (status in ('draft', 'active', 'finished')),
  starts_at          timestamptz,
  created_at         timestamptz not null default now()
);

create table public.league_members (
  league_id uuid not null references public.leagues (id) on delete cascade,
  player_id uuid not null references public.profiles (id),
  joined_at timestamptz not null default now(),
  primary key (league_id, player_id)
);

create table public.league_fixtures (
  id         uuid primary key default gen_random_uuid(),
  league_id  uuid not null references public.leagues (id) on delete cascade,
  round      int  not null check (round >= 1),
  white_id   uuid not null references public.profiles (id),
  black_id   uuid not null references public.profiles (id),
  due_at     timestamptz,
  status     text not null default 'pending' check (status in ('pending', 'playing', 'done', 'forfeit')),
  result     text check (result in ('1-0', '0-1', '1/2-1/2')),
  forfeit_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  check (white_id <> black_id),
  unique (league_id, round, white_id),
  unique (league_id, round, black_id)
);

-- ---------------------------------------------------------------------
-- Game online (teman via link / fixture liga)
-- ---------------------------------------------------------------------
create table public.games (
  id                uuid primary key default gen_random_uuid(),
  created_by        uuid not null references public.profiles (id),
  white_id          uuid references public.profiles (id),
  black_id          uuid references public.profiles (id),
  status            text not null default 'waiting'
                    check (status in ('waiting', 'active', 'finished', 'aborted')),
  initial_fen       text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  fen               text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn               text not null default '',
  ply               int  not null default 0 check (ply >= 0),
  base_ms           int  not null check (base_ms between 60000 and 10800000),
  inc_ms            int  not null default 0 check (inc_ms between 0 and 180000),
  white_ms          int  not null,
  black_ms          int  not null,
  last_move_at      timestamptz,
  started_at        timestamptz,
  ended_at          timestamptz,
  result            text check (result in ('1-0', '0-1', '1/2-1/2')),
  termination       text check (termination in (
                      'checkmate', 'resign', 'timeout', 'stalemate', 'threefold',
                      'fifty_moves', 'insufficient_material', 'agreement', 'abort', 'forfeit')),
  draw_offer_by     uuid references public.profiles (id),
  invite_code       text unique check (invite_code ~ '^[A-Za-z0-9]{8,16}$'),
  league_fixture_id uuid unique references public.league_fixtures (id),
  rematch_of        uuid references public.games (id),
  created_at        timestamptz not null default now(),
  check (white_id is null or black_id is null or white_id <> black_id),
  check ((status = 'finished') = (result is not null))
);

create index games_white_idx  on public.games (white_id, status);
create index games_black_idx  on public.games (black_id, status);
create index games_status_idx on public.games (status, created_at desc);

-- Event log langkah (append-only) — sumber replay & statistik
create table public.moves (
  game_id    uuid not null references public.games (id) on delete cascade,
  ply        int  not null check (ply >= 1),
  uci        text not null check (uci ~ '^[a-h][1-8][a-h][1-8][qrbn]?$'),
  san        text not null,
  fen_after  text not null,
  white_ms   int  not null,
  black_ms   int  not null,
  think_ms   int  not null default 0,
  created_at timestamptz not null default now(),
  primary key (game_id, ply)
);

-- ---------------------------------------------------------------------
-- Game vs komputer (disimpan setelah selesai, dari client)
-- ---------------------------------------------------------------------
create table public.ai_games (
  id          uuid primary key default gen_random_uuid(),
  player_id   uuid not null default auth.uid() references public.profiles (id),
  level       int  not null check (level between 1 and 8),
  player_color text not null check (player_color in ('white', 'black')),
  pgn         text not null check (char_length(pgn) <= 20000),
  result      text not null check (result in ('1-0', '0-1', '1/2-1/2', '*')),
  termination text,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- RLS: anggota boleh membaca; tulis hanya lewat server (kecuali ai_games milik sendiri)
-- ---------------------------------------------------------------------
alter table public.leagues         enable row level security;
alter table public.league_members  enable row level security;
alter table public.league_fixtures enable row level security;
alter table public.games           enable row level security;
alter table public.moves           enable row level security;
alter table public.ai_games        enable row level security;

revoke all on public.leagues, public.league_members, public.league_fixtures,
              public.games, public.moves, public.ai_games
  from anon, authenticated;

grant select on public.leagues, public.league_members, public.league_fixtures,
                public.games, public.moves
  to authenticated;
grant select, insert on public.ai_games to authenticated;

create policy "anggota lihat liga"      on public.leagues         for select to authenticated using ((select public.is_member()));
create policy "anggota lihat peserta"   on public.league_members  for select to authenticated using ((select public.is_member()));
create policy "anggota lihat jadwal"    on public.league_fixtures for select to authenticated using ((select public.is_member()));
create policy "anggota lihat game"      on public.games           for select to authenticated using ((select public.is_member()));
create policy "anggota lihat langkah"   on public.moves           for select to authenticated using ((select public.is_member()));

create policy "lihat game AI sendiri"   on public.ai_games for select to authenticated
  using (player_id = (select auth.uid()));
create policy "simpan game AI sendiri"  on public.ai_games for insert to authenticated
  with check (player_id = (select auth.uid()) and (select public.is_member()));

-- ---------------------------------------------------------------------
-- Realtime: perubahan games & moves dikirim ke client (mengikuti RLS)
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table public.games, public.moves;

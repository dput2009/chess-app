-- =====================================================================
-- 0001: Allowlist email + profil pemain
-- Hanya email yang terdaftar di allowed_emails yang bisa membuat akun.
-- Isi allowlist TIDAK ditaruh di migrasi (repo publik) — diisi via SQL/admin.
-- =====================================================================

create table public.allowed_emails (
  email      text primary key check (email = lower(email) and position('@' in email) > 1),
  role       text not null default 'player' check (role in ('admin', 'player')),
  note       text,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text not null unique,
  username     text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  avatar_url   text,
  role         text not null default 'player' check (role in ('admin', 'player')),
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Helper untuk RLS (security definer agar tidak rekursif terhadap RLS profiles)
-- ---------------------------------------------------------------------
create or replace function public.is_member()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()));
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;

-- ---------------------------------------------------------------------
-- Tolak pendaftaran email di luar allowlist (BEFORE INSERT auth.users)
-- ---------------------------------------------------------------------
create or replace function public.enforce_allowlist()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.email is null
     or not exists (select 1 from public.allowed_emails a where a.email = lower(new.email)) then
    raise exception 'EMAIL_NOT_ALLOWED: %', coalesce(new.email, '(tanpa email)')
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger enforce_allowlist
  before insert on auth.users
  for each row execute function public.enforce_allowlist();

-- ---------------------------------------------------------------------
-- Buat profil otomatis setelah user terbentuk (AFTER INSERT auth.users)
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  base  text;
  uname text;
  n     int := 0;
  r     text;
begin
  base := left(lower(regexp_replace(split_part(new.email, '@', 1), '[^a-zA-Z0-9_]', '_', 'g')), 16);
  if char_length(base) < 3 then
    base := base || 'pemain';
  end if;
  uname := base;
  while exists (select 1 from public.profiles p where p.username = uname) loop
    n := n + 1;
    uname := base || n::text;
  end loop;

  select a.role into r from public.allowed_emails a where a.email = lower(new.email);

  insert into public.profiles (id, email, username, display_name, avatar_url, role)
  values (
    new.id,
    lower(new.email),
    uname,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', uname), 40),
    new.raw_user_meta_data ->> 'avatar_url',
    coalesce(r, 'player')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

revoke execute on function public.enforce_allowlist() from public, anon, authenticated;
revoke execute on function public.handle_new_user()   from public, anon, authenticated;
revoke execute on function public.is_member()         from public, anon;
revoke execute on function public.is_admin()          from public, anon;
grant  execute on function public.is_member() to authenticated;
grant  execute on function public.is_admin()  to authenticated;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.allowed_emails enable row level security;
alter table public.profiles       enable row level security;

revoke all on public.allowed_emails from anon, authenticated;
grant select, insert, update, delete on public.allowed_emails to authenticated;

create policy "admin kelola allowlist" on public.allowed_emails
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, username) on public.profiles to authenticated;

create policy "anggota lihat profil" on public.profiles
  for select to authenticated
  using ((select public.is_member()));

create policy "ubah profil sendiri" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

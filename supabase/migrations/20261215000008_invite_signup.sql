-- =====================================================================
-- 0008: Pendaftaran lewat tautan undangan (+ mode terbuka untuk semua)
--
-- Sebelumnya: email di luar allowed_emails DITOLAK saat membuat akun.
-- Sekarang:  akun Google apa pun boleh terbentuk, tetapi berstatus 'pending'
--            sampai menukarkan undangan yang sah:
--              • tautan tantangan yang masih menunggu lawan (games.status='waiting'), atau
--              • tautan liga yang masih membuka pendaftaran (leagues.status='registration').
--            Email di allowed_emails, atau saat mode pendaftaran 'open', langsung 'active'.
-- Status juga ditulis ke auth.users.raw_app_meta_data.member (masuk ke JWT) supaya
-- proxy bisa mengarahkan akun pending tanpa query database di setiap request.
-- Sumber kebenaran tetap profiles.status (RLS memakai private.is_member()).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Pengaturan aplikasi (mode pendaftaran)
-- ---------------------------------------------------------------------
create table private.app_settings (
  key   text primary key,
  value text not null
);
insert into private.app_settings (key, value) values ('signup_mode', 'invite');

create or replace function private.signup_mode()
returns text
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select value from private.app_settings where key = 'signup_mode'), 'invite');
$$;

-- ---------------------------------------------------------------------
-- Status anggota
-- ---------------------------------------------------------------------
alter table public.profiles
  add column status       text not null default 'active' check (status in ('active', 'pending', 'blocked')),
  add column invited_by   uuid references public.profiles (id) on delete set null,
  add column activated_at timestamptz;

update public.profiles set activated_at = created_at where activated_at is null;

-- Akun yang sudah ada = anggota (klaim JWT, berlaku setelah token diperbarui)
update auth.users u
   set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb) || '{"member": true}'::jsonb
 where exists (select 1 from public.profiles p where p.id = u.id and p.status = 'active');

-- ---------------------------------------------------------------------
-- Ganti penolakan allowlist dengan klasifikasi akun baru
-- ---------------------------------------------------------------------
drop trigger enforce_allowlist on auth.users;
drop function private.enforce_allowlist();

create or replace function private.classify_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  ok boolean;
begin
  if new.email is null then
    raise exception 'EMAIL_REQUIRED' using errcode = 'P0001';
  end if;
  ok := private.signup_mode() = 'open'
        or exists (select 1 from public.allowed_emails a where a.email = lower(new.email));
  new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('member', ok);
  return new;
end;
$$;

create trigger classify_new_user
  before insert on auth.users
  for each row execute function private.classify_new_user();

-- Username unik dari NAMA (bukan dari email — bagian depan email tidak boleh terlihat pemain lain).
create or replace function private.make_username(p_name text, p_self uuid default null)
returns text
language plpgsql stable security definer
set search_path = ''
as $$
declare
  base  text;
  uname text;
  n     int := 0;
begin
  base := left(trim(both '_' from regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]+', '_', 'g')), 16);
  if char_length(base) < 3 then
    base := 'pemain';
  end if;
  uname := base;
  while exists (select 1 from public.profiles p where p.username = uname and p.id is distinct from p_self) loop
    n := n + 1;
    uname := left(base, 16) || n::text;
  end loop;
  return uname;
end;
$$;
revoke execute on function private.make_username(text, uuid) from public, anon, authenticated;

-- Ganti username lama yang dibuat dari email
update public.profiles p set username = private.make_username(p.display_name, p.id);

create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  dname  text;
  r      text;
  member boolean := coalesce((new.raw_app_meta_data ->> 'member')::boolean, false);
begin
  dname := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
                         nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
                         'Pemain'), 40);

  select a.role into r from public.allowed_emails a where a.email = lower(new.email);

  insert into public.profiles (id, email, username, display_name, avatar_url, role, status, activated_at)
  values (
    new.id,
    lower(new.email),
    private.make_username(dname),
    dname,
    new.raw_user_meta_data ->> 'avatar_url',
    coalesce(r, 'player'),
    case when member then 'active' else 'pending' end,
    case when member then now() end
  );
  return new;
end;
$$;

revoke execute on function private.classify_new_user() from public, anon, authenticated;
revoke execute on function private.signup_mode()       from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Keanggotaan = profil berstatus active
-- ---------------------------------------------------------------------
create or replace function private.is_member()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'active');
$$;

create or replace function private.require_member()
returns uuid
language plpgsql stable security definer
set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.profiles where id = me and status = 'active') then
    raise exception 'NOT_MEMBER' using errcode = '42501';
  end if;
  return me;
end;
$$;

-- Profil: anggota melihat profil anggota lain (aktif/diblokir — riwayat game tetap utuh),
-- tidak melihat akun pending; akun pending hanya melihat profilnya sendiri.
drop policy "anggota lihat profil" on public.profiles;
create policy "lihat profil" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (status <> 'pending' and (select private.is_member())));

-- Email TIDAK lagi bisa dibaca anggota lain (privilese per kolom).
revoke select on public.profiles from authenticated;
grant select (id, username, display_name, avatar_url, role, status, created_at) on public.profiles to authenticated;

-- ---------------------------------------------------------------------
-- Aktivasi
-- ---------------------------------------------------------------------
create or replace function private.activate_member(p_user uuid, p_inviter uuid, p_status text default 'active')
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.profiles
     set status = p_status,
         invited_by = coalesce(invited_by, p_inviter),
         activated_at = case when p_status = 'active' then coalesce(activated_at, now()) else activated_at end
   where id = p_user;
  update auth.users
     set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('member', p_status = 'active')
   where id = p_user;
end;
$$;
revoke execute on function private.activate_member(uuid, uuid, text) from public, anon, authenticated;

-- Tukar undangan. p_kind: 'challenge' (p_ref = kode undangan), 'league' (p_ref = id liga),
-- 'check' (cek ulang allowlist / mode terbuka). Mengembalikan status akhir akun.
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
    return st; -- sudah aktif, atau diblokir (undangan tidak membuka blokir)
  end if;

  if p_kind = 'challenge' and p_ref ~ '^[A-Za-z0-9]{6,32}$' then
    select g.created_by into inviter
      from public.games g
      join public.profiles p on p.id = g.created_by and p.status = 'active'
     where g.invite_code = p_ref and g.status = 'waiting';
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
revoke execute on function public.redeem_invite(text, text) from public, anon;
grant  execute on function public.redeem_invite(text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------
create or replace function public.get_signup_mode()
returns text
language sql stable security definer
set search_path = ''
as $$
  select private.signup_mode();
$$;
revoke execute on function public.get_signup_mode() from public;
grant  execute on function public.get_signup_mode() to anon, authenticated;

create or replace function public.admin_set_signup_mode(p_mode text)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'NOT_ADMIN' using errcode = '42501';
  end if;
  if p_mode not in ('invite', 'open') then
    raise exception 'BAD_SIGNUP_MODE';
  end if;
  update private.app_settings set value = p_mode where key = 'signup_mode';
end;
$$;

create or replace function public.admin_set_member_status(p_user uuid, p_status text)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'NOT_ADMIN' using errcode = '42501';
  end if;
  if p_status not in ('active', 'blocked') then
    raise exception 'BAD_STATUS';
  end if;
  if p_user = auth.uid() then
    raise exception 'CANNOT_CHANGE_SELF';
  end if;
  perform private.activate_member(p_user, null, p_status);
end;
$$;

-- Akun yang menunggu / diblokir (hanya untuk admin; email disamarkan, mis. d***@gmail.com).
create or replace function public.admin_list_accounts()
returns table (id uuid, email_masked text, display_name text, avatar_url text, status text, created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'NOT_ADMIN' using errcode = '42501';
  end if;
  return query
    select p.id,
           left(p.email, 1) || '***@' || split_part(p.email, '@', 2),
           p.display_name, p.avatar_url, p.status, p.created_at
      from public.profiles p
     where p.status in ('pending', 'blocked')
     order by p.created_at desc
     limit 200;
end;
$$;

revoke execute on function public.admin_set_signup_mode(text)           from public, anon;
revoke execute on function public.admin_set_member_status(uuid, text)   from public, anon;
revoke execute on function public.admin_list_accounts()                 from public, anon;
grant  execute on function public.admin_set_signup_mode(text)           to authenticated;
grant  execute on function public.admin_set_member_status(uuid, text)   to authenticated;
grant  execute on function public.admin_list_accounts()                 to authenticated;

-- ---------------------------------------------------------------------
-- Alias pemain: nama tampilan + username diisi sendiri
-- ---------------------------------------------------------------------
alter table public.profiles add column profile_set_at timestamptz;
grant select (profile_set_at) on public.profiles to authenticated;

-- Ubah profil hanya lewat RPC (validasi + pesan galat yang jelas)
revoke update on public.profiles from authenticated;

create or replace function public.update_my_profile(p_display_name text, p_username text)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me    uuid := auth.uid();
  dname text := regexp_replace(trim(coalesce(p_display_name, '')), '\s+', ' ', 'g');
  uname text := lower(trim(coalesce(p_username, '')));
begin
  if me is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  if char_length(dname) not between 2 and 40 or dname ~ '@' then
    raise exception 'BAD_DISPLAY_NAME';
  end if;
  if uname !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'BAD_USERNAME';
  end if;
  if uname in ('admin', 'administrator', 'bidak', 'komputer', 'stockfish', 'system', 'sistem') then
    raise exception 'USERNAME_RESERVED';
  end if;
  if exists (select 1 from public.profiles p where p.username = uname and p.id <> me) then
    raise exception 'USERNAME_TAKEN';
  end if;
  update public.profiles
     set display_name = dname, username = uname, profile_set_at = now()
   where id = me;
end;
$$;
revoke execute on function public.update_my_profile(text, text) from public, anon;
grant  execute on function public.update_my_profile(text, text) to authenticated;

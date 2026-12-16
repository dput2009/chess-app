-- Username otomatis dulu dipotong ke 16 karakter, padahal batasnya 20
-- ("Feri Haldi Tanjung" → @feri_haldi_tanju). Pakai batas penuh 20; angka
-- penanda duplikat memotong dasar nama secukupnya supaya total tetap ≤ 20.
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
  base := trim(both '_' from left(trim(both '_' from regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]+', '_', 'g')), 20));
  if char_length(base) < 3 then
    base := 'pemain';
  end if;
  uname := base;
  while exists (select 1 from public.profiles p where p.username = uname and p.id is distinct from p_self) loop
    n := n + 1;
    uname := left(base, 20 - char_length(n::text)) || n::text;
  end loop;
  return uname;
end;
$$;
revoke execute on function private.make_username(text, uuid) from public, anon, authenticated;

-- Perbaiki username otomatis yang terpotong. Username yang sudah dipilih
-- sendiri oleh pemain (profile_set_at terisi) tidak disentuh.
do $$
declare
  r record;
begin
  for r in
    select id, display_name from public.profiles
     where profile_set_at is null
     order by created_at
  loop
    update public.profiles
       set username = private.make_username(r.display_name, r.id)
     where id = r.id;
  end loop;
end;
$$;

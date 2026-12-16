-- Seed KHUSUS database lokal (`supabase start` / `supabase db reset`).
-- Tidak pernah dijalankan oleh `supabase db push`, jadi production tidak tersentuh.
-- 10 akun tes: tes1@bidak.local … tes10@bidak.local, password: bidak123 (tes1 = admin).

insert into public.allowed_emails (email, role, note)
select 'tes' || i || '@bidak.local', case when i = 1 then 'admin' else 'player' end, 'akun tes lokal'
  from generate_series(1, 10) i;

do $$
declare
  names text[] := array['Admin Tes', 'Budi Santoso', 'Citra Lestari', 'Dewi Anggraini', 'Eko Prasetyo',
                        'Fajar Nugroho', 'Gita Permata', 'Hendra Wijaya', 'Indah Puspita', 'Joko Susilo'];
  uid uuid;
  mail text;
begin
  for i in 1 .. 10 loop
    uid  := gen_random_uuid();
    mail := 'tes' || i || '@bidak.local';
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail,
            extensions.crypt('bidak123', extensions.gen_salt('bf')), now(),
            '{"provider": "email", "providers": ["email"]}', jsonb_build_object('full_name', names[i]),
            now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), uid, uid::text, 'email',
            jsonb_build_object('sub', uid::text, 'email', mail, 'email_verified', true), now(), now(), now());
  end loop;
end;
$$;

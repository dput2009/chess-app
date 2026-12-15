-- =====================================================================
-- 0003: Pindahkan helper RLS ke schema `private` (tidak diekspos Data API)
-- Policy merujuk fungsi lewat OID, jadi ikut berpindah otomatis.
-- =====================================================================
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role, supabase_auth_admin;

alter function public.is_member() set schema private;
alter function public.is_admin()  set schema private;
alter function public.enforce_allowlist() set schema private;
alter function public.handle_new_user()   set schema private;

grant execute on function private.is_member() to authenticated, service_role;
grant execute on function private.is_admin()  to authenticated, service_role;

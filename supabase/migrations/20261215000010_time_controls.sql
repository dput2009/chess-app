-- Kontrol waktu tantangan: dari 5 preset tetap menjadi rentang (preset per kategori + kustom).
-- Liga tetap memakai private.valid_time_control (5 preset).

create or replace function private.valid_challenge_time(p_base_ms int, p_inc_ms int)
returns boolean
language sql immutable
set search_path = ''
as $$
  select coalesce(
    p_base_ms between 60000 and 10800000 and p_base_ms % 60000 = 0   -- 1–180 menit, bulat
    and p_inc_ms between 0 and 60000 and p_inc_ms % 1000 = 0         -- 0–60 detik, bulat
    and (p_base_ms >= 180000 or p_inc_ms >= 1000),                   -- < 3 menit wajib ada tambahan
    false);
$$;
revoke execute on function private.valid_challenge_time(int, int) from public, anon, authenticated;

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
  if not private.valid_challenge_time(p_base_ms, p_inc_ms) then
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

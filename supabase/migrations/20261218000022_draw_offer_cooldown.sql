-- Anti-spam tawaran remis: setelah menawarkan, pemain yang sama baru boleh menawarkan lagi
-- 5 langkah kemudian (10 ply), baik tawaran sebelumnya ditolak maupun hangus karena lawan melangkah.
-- Menerima tawaran lawan tidak dibatasi.

create table private.draw_offer_log (
  game_id uuid not null references public.games(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  ply     int  not null,
  primary key (game_id, user_id)
);

create or replace function public.offer_draw(p_game_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  g public.games%rowtype;
  last_ply int;
begin
  select * into g from public.games where id = p_game_id for update;
  if not found or not (me = g.white_id or me = g.black_id) then
    raise exception 'NOT_PLAYER' using errcode = '42501';
  end if;
  if g.status <> 'active' then
    raise exception 'CANNOT_OFFER_DRAW' using errcode = '22023';
  end if;

  -- Lawan sudah menawarkan → terima.
  if g.draw_offer_by is not null and g.draw_offer_by <> me then
    update public.games
       set status = 'finished', result = '1/2-1/2', termination = 'agreement',
           ended_at = now(), draw_offer_by = null
     where id = g.id;
    return;
  end if;

  -- Tawaran baru: mulai langkah ke-30 (ply 58).
  if g.ply < 58 then
    raise exception 'CANNOT_OFFER_DRAW' using errcode = '22023';
  end if;
  if g.draw_offer_by is null then
    select ply into last_ply from private.draw_offer_log where game_id = g.id and user_id = me;
    if last_ply is not null and g.ply < last_ply + 10 then
      raise exception 'DRAW_OFFER_TOO_SOON' using errcode = '22023';
    end if;
    insert into private.draw_offer_log (game_id, user_id, ply) values (g.id, me, g.ply)
    on conflict (game_id, user_id) do update set ply = excluded.ply;
    update public.games set draw_offer_by = me where id = g.id;
  end if;
end;
$$;

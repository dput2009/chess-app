-- Tawaran remis baru hanya boleh mulai langkah ke-30 (aturan Sofia), di semua game.
-- ply 58 = 29 langkah penuh selesai, langkah ke-30 sedang berjalan.
-- Menerima tawaran yang sudah ada tetap boleh kapan saja, supaya tawaran lama tidak macet.
-- Remis otomatis (posisi berulang 3x, 50 langkah, pat, materi tidak cukup) tidak berubah:
-- diputuskan oleh Edge Function game-move.

create or replace function public.offer_draw(p_game_id uuid)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := private.require_member();
  g public.games%rowtype;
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

  -- Tawaran baru.
  if g.ply < 58 then
    raise exception 'CANNOT_OFFER_DRAW' using errcode = '22023';
  end if;
  if g.draw_offer_by is null then
    update public.games set draw_offer_by = me where id = g.id;
  end if;
end;
$$;

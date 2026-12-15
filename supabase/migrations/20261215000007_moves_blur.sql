-- Fair-play: lama aplikasi tidak aktif (tab tersembunyi / jendela tidak fokus) selama giliran pemain.
-- Dilaporkan klien → hanya sinyal pendukung (mudah diakali), tidak pernah dipakai untuk vonis otomatis.

alter table public.moves
  add column blur_ms int not null default 0 check (blur_ms >= 0);

-- Ganti apply_move: parameter baru p_blur_ms (default 0) di akhir, supaya Edge Function versi lama
-- (13 argumen bernama) tetap berjalan selama masa deploy.
drop function public.apply_move(uuid, int, uuid, text, text, text, text, int, int, int, timestamptz, text, text);

create function public.apply_move(
  p_game_id uuid,
  p_expected_ply int,
  p_mover uuid,
  p_uci text,
  p_san text,
  p_fen text,
  p_pgn text,
  p_white_ms int,
  p_black_ms int,
  p_think_ms int,
  p_moved_at timestamptz,
  p_result text default null,
  p_termination text default null,
  p_blur_ms int default 0
)
returns boolean
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  update public.games
     set fen = p_fen,
         pgn = p_pgn,
         ply = ply + 1,
         white_ms = p_white_ms,
         black_ms = p_black_ms,
         last_move_at = p_moved_at,
         draw_offer_by = case when draw_offer_by = p_mover then draw_offer_by else null end,
         status = case when p_result is null then status else 'finished' end,
         result = p_result,
         termination = p_termination,
         ended_at = case when p_result is null then null else p_moved_at end
   where id = p_game_id and ply = p_expected_ply and status = 'active';
  if not found then
    return false;
  end if;

  insert into public.moves (game_id, ply, uci, san, fen_after, white_ms, black_ms, think_ms, blur_ms, created_at)
  values (p_game_id, p_expected_ply + 1, p_uci, p_san, p_fen, p_white_ms, p_black_ms,
          greatest(p_think_ms, 0), greatest(coalesce(p_blur_ms, 0), 0), p_moved_at);
  return true;
end;
$$;

revoke execute on function public.apply_move(uuid, int, uuid, text, text, text, text, int, int, int, timestamptz, text, text, int)
  from public, anon, authenticated;
grant execute on function public.apply_move(uuid, int, uuid, text, text, text, text, int, int, int, timestamptz, text, text, int)
  to service_role;

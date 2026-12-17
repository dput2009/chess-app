-- =====================================================================
-- 0017: Buka kembali pendaftaran liga
-- * reopen_league: pengelola membuka lagi pendaftaran setelah jadwal dibuat atau
--   dipublikasikan, selama belum ada satu pun room yang dibuka. Jadwal dihapus,
--   peserta tetap. Bila sudah terpublikasi, peserta diberi tahu jadwalnya ditarik.
-- * update_league_schedule: memperpanjang batas pendaftaran saat jadwal sudah
--   dibuat kini benar-benar membuka pendaftaran (dulu hanya tanggalnya yang
--   berubah, sehingga tautan liga tetap ditolak).
-- * Publikasi ulang mengirim notifikasi lagi (kunci dedupe memakai waktu publikasi).
-- =====================================================================

create or replace function public.reopen_league(p_league_id uuid, p_registration_until timestamptz)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype := private.lock_league_as_manager(p_league_id);
  m record;
begin
  if l.status not in ('registration', 'pairing', 'active')
     or exists (select 1 from public.league_fixtures
                 where league_id = p_league_id and (status <> 'scheduled' or game_id is not null)) then
    raise exception 'LEAGUE_ALREADY_STARTED' using errcode = '22023';
  end if;
  if p_registration_until is null or p_registration_until <= now() or p_registration_until > l.first_round_at then
    raise exception 'BAD_SCHEDULE' using errcode = '22023';
  end if;

  delete from public.league_fixtures where league_id = p_league_id;
  update public.league_members set seed = null where league_id = p_league_id;
  update public.leagues
     set status = 'registration', published_at = null, registration_until = p_registration_until
   where id = p_league_id;

  if l.status = 'active' then
    begin
      for m in select player_id from public.league_members where league_id = p_league_id and status = 'registered' loop
        perform private.push_notify(
          m.player_id, 'reopen:' || l.id || ':' || m.player_id || ':' || extract(epoch from now())::bigint,
          'Jadwal ditarik: ' || left(l.name, 50),
          'Pendaftaran dibuka lagi, jadi jadwal sebelumnya tidak berlaku. Jadwal baru menyusul.',
          '/league/' || l.id, 'league-' || l.id, l.first_round_at);
      end loop;
    exception when others then
      raise warning 'push reopen %: %', l.id, sqlerrm;  -- notifikasi tidak boleh menggagalkan liga
    end;
  end if;
end;
$$;

revoke execute on function public.reopen_league(uuid, timestamptz) from public, anon;
grant  execute on function public.reopen_league(uuid, timestamptz) to authenticated;

create or replace function public.update_league_schedule(
  p_league_id uuid,
  p_registration_until timestamptz,
  p_first_round_at timestamptz,
  p_round_interval_days int default null,
  p_open_before_min int default null,
  p_grace_min int default null,
  p_rounds_per_night int default null,
  p_session_break_min int default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  l public.leagues%rowtype := private.lock_league_as_manager(p_league_id);
  new_rpn int;
begin
  if l.status not in ('registration', 'pairing') then
    raise exception 'LEAGUE_ALREADY_STARTED' using errcode = '22023';
  end if;
  if p_first_round_at < p_registration_until or p_first_round_at <= now() then
    raise exception 'BAD_SCHEDULE' using errcode = '22023';
  end if;
  new_rpn := case when l.schedule_mode = 'dated' then coalesce(p_rounds_per_night, l.rounds_per_night) else 1 end;
  update public.leagues
     set registration_until = p_registration_until,
         first_round_at = p_first_round_at,
         round_interval_days = case when schedule_mode = 'dated' then coalesce(p_round_interval_days, round_interval_days) end,
         rounds_per_night = new_rpn,
         open_before_min = coalesce(p_open_before_min, open_before_min),
         grace_min = coalesce(p_grace_min, grace_min),
         session_break_min = coalesce(p_session_break_min, session_break_min)
   where id = p_league_id;
  if l.status = 'pairing' and p_registration_until > l.registration_until and p_registration_until > now() then
    -- batas daftar diperpanjang → pendaftaran dibuka lagi, jadwal yang sudah diacak dihapus
    perform private.league_reset_pairing(p_league_id);
  elsif l.status = 'pairing' and new_rpn <> l.rounds_per_night then
    -- syarat "tidak bertemu dua kali semalam" bergantung pada R → susun ulang
    perform public.generate_league_schedule(p_league_id);
  else
    perform private.league_assign_times(p_league_id);
  end if;
end;
$$;

create or replace function private.on_league_published_push()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  m record;
  f public.league_fixtures%rowtype;
  starts timestamptz;
begin
  for m in select player_id from public.league_members where league_id = new.id and status = 'registered' loop
    select * into f from public.league_fixtures
     where league_id = new.id and (white_id = m.player_id or black_id = m.player_id)
     order by round limit 1;
    continue when not found;
    starts := coalesce(f.scheduled_at, f.chain_after, new.first_round_at);
    perform private.push_notify(
      m.player_id,
      'publish:' || new.id || ':' || m.player_id || ':' || extract(epoch from coalesce(new.published_at, now()))::bigint,
      'Jadwal terbit: ' || left(new.name, 50),
      format('Game pertama Anda vs %s, %s pukul %s WIB.',
             private.player_name(case when f.white_id = m.player_id then f.black_id else f.white_id end),
             private.wib_day(starts), private.wib_time(starts)),
      '/league/' || new.id, 'league-' || new.id, greatest(starts, now() + interval '1 hour'));
  end loop;
  return null;
exception when others then
  raise warning 'push league %: %', new.id, sqlerrm;
  return null;
end;
$$;

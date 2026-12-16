"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useNow } from "@/lib/use-now";
import { useOrigin } from "@/lib/use-origin";
import { friendlyError, timeControlLabel, type PlayerInfo } from "@/lib/online";
import { computeStandings } from "@/lib/league/standings";
import { fixturePhase, formatCountdown, formatDateTime, nightCount } from "@/lib/league/time";
import {
  FIXTURE_COLUMNS,
  LEAGUE_COLUMNS,
  MEMBER_COLUMNS,
  type FixtureRow,
  type LeagueRow,
  type MemberRow,
} from "@/lib/league/types";
import { StatusBadge } from "./status-badge";
import { StandingsTable } from "./standings-table";
import { ScheduleList } from "./schedule-list";
import { ManagerPanel } from "./manager-panel";

interface Props {
  me: string;
  isAdmin: boolean;
  initialLeague: LeagueRow;
  initialMembers: MemberRow[];
  initialFixtures: FixtureRow[];
  initialPlayers: Record<string, PlayerInfo>;
}

export function LeagueView({ me, isAdmin, initialLeague, initialMembers, initialFixtures, initialPlayers }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [league, setLeague] = useState(initialLeague);
  const [members, setMembers] = useState(initialMembers);
  const [fixtures, setFixtures] = useState(initialFixtures);
  const [players, setPlayers] = useState(initialPlayers);
  const [allPlayers, setAllPlayers] = useState<PlayerInfo[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const now = useNow(1000);
  const [copied, setCopied] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const refetchTimer = useRef<number | null>(null);
  const id = league.id;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 4000);
  }, []);

  const refetch = useCallback(async () => {
    const [{ data: l }, { data: m }, { data: f }] = await Promise.all([
      supabase.from("leagues").select(LEAGUE_COLUMNS).eq("id", id).maybeSingle(),
      supabase.from("league_members").select(MEMBER_COLUMNS).eq("league_id", id).order("joined_at"),
      supabase.from("league_fixtures").select(FIXTURE_COLUMNS).eq("league_id", id).order("round").order("board"),
    ]);
    if (l) setLeague(l as LeagueRow);
    if (m) setMembers(m as MemberRow[]);
    if (f) setFixtures(f as FixtureRow[]);
  }, [id, supabase]);

  // Realtime: perubahan liga/peserta/jadwal → ambil ulang (digabung 300 ms)
  useEffect(() => {
    const schedule = () => {
      if (refetchTimer.current) window.clearTimeout(refetchTimer.current);
      refetchTimer.current = window.setTimeout(() => void refetch(), 300);
    };
    const channel = supabase
      .channel(`league:${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "leagues", filter: `id=eq.${id}` }, schedule)
      .on("postgres_changes", { event: "*", schema: "public", table: "league_members", filter: `league_id=eq.${id}` }, schedule)
      .on("postgres_changes", { event: "*", schema: "public", table: "league_fixtures", filter: `league_id=eq.${id}` }, schedule)
      .subscribe((status) => status === "SUBSCRIBED" && schedule());
    const onVisible = () => document.visibilityState === "visible" && schedule();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [id, refetch, supabase]);

  // Profil peserta baru
  useEffect(() => {
    const missing = members.map((m) => m.player_id).filter((p) => !players[p]);
    if (missing.length === 0) return;
    void supabase
      .from("profiles")
      .select("id, display_name, username, avatar_url")
      .in("id", missing)
      .then(({ data }) => data && setPlayers((prev) => ({ ...prev, ...Object.fromEntries(data.map((p) => [p.id, p as PlayerInfo])) })));
  }, [members, players, supabase]);

  async function rpc(fn: string, args: Record<string, unknown>) {
    setBusy(true);
    const { data, error } = await supabase.rpc(fn, args);
    setBusy(false);
    if (error) showToast(friendlyError(error.message));
    void refetch();
    return error ? null : data;
  }

  async function loadAllPlayers() {
    if (allPlayers) return;
    const { data } = await supabase.from("profiles").select("id, display_name, username, avatar_url").order("display_name");
    setAllPlayers((data ?? []) as PlayerInfo[]);
  }

  // --- Turunan -------------------------------------------------------------
  const canManage = league.created_by === me || isAdmin;
  const myMember = members.find((m) => m.player_id === me);
  const registered = members.filter((m) => m.status === "registered");
  const scheduledPlayers = members.filter((m) => fixtures.some((f) => f.white_id === m.player_id || f.black_id === m.player_id)).map((m) => m.player_id);
  const standings = useMemo(
    () =>
      computeStandings(
        members.map((m) => ({ id: m.player_id, withdrawn: m.status === "withdrawn" })),
        fixtures,
      ),
    [members, fixtures],
  );
  const myNext = fixtures.find(
    (f) => (f.white_id === me || f.black_id === me) && ["scheduled", "open", "playing"].includes(f.status),
  );
  const regOpen = league.status === "registration" && now !== null && now <= Date.parse(league.registration_until);
  const full = registered.length >= league.max_players;
  const rounds = new Set(fixtures.map((f) => f.round)).size;
  const origin = useOrigin();
  const leagueUrl = origin ? `${origin}/league/${id}` : "";

  async function copyLink() {
    await navigator.clipboard.writeText(leagueUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 px-3 py-5 sm:px-4 sm:py-8">
      {/* Kepala */}
      <section>
        <Link href="/league" className="text-sm text-muted hover:text-text">← Semua liga</Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{league.name}</h1>
              <StatusBadge status={league.status} />
            </div>
            <p className="mt-1 text-sm text-muted">
              {timeControlLabel(league.base_ms, league.inc_ms)} ·{" "}
              {league.double_round_robin ? "double round-robin" : "round-robin"} ·{" "}
              {league.schedule_mode === "dated" ? scheduleSummary(league, fixtures) : "satu sesi"}{" "}
              · pengelola {players[league.created_by]?.display_name ?? "—"}
            </p>
            <p className="mt-0.5 text-sm text-muted">
              {league.schedule_mode === "dated" ? (league.rounds_per_night > 1 ? "Malam 1" : "Ronde 1") : "Sesi"}:{" "}
              {formatDateTime(league.first_round_at)} · room dibuka {league.open_before_min} mnt sebelumnya · toleransi{" "}
              {league.grace_min} mnt
              {league.schedule_mode === "dated" && league.rounds_per_night > 1 && ` · jeda antar game ${league.session_break_min} mnt`}
            </p>
            {league.description && <p className="mt-2 max-w-2xl whitespace-pre-line text-sm">{league.description}</p>}
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <button type="button" onClick={copyLink} className="rounded-lg border border-line bg-surface px-3 py-2.5 sm:py-1.5">
              {copied ? "✓ Tersalin" : "Salin tautan"}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Ikut liga catur "${league.name}" di Bidak: ${leagueUrl}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-line bg-surface px-3 py-2.5 sm:py-1.5"
            >
              WhatsApp
            </a>
            {myMember && fixtures.length > 0 && league.status !== "cancelled" && (
              <a href={`/league/${id}/calendar`} className="rounded-lg border border-line bg-surface px-3 py-2.5 sm:py-1.5" title="Unduh jadwal Anda ke kalender HP/laptop">
                📅 Kalender
              </a>
            )}
          </div>
        </div>
      </section>

      {toast && (
        <div role="status" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm text-danger">
          {toast}
        </div>
      )}

      {/* Aksi saya */}
      <MyPanel
        league={league}
        isMember={Boolean(myMember)}
        withdrawn={myMember?.status === "withdrawn"}
        regOpen={regOpen}
        full={full}
        busy={busy}
        myNext={myNext}
        players={players}
        me={me}
        now={now}
        onJoin={() => void rpc("join_league", { p_league_id: id })}
        onLeave={() => void rpc("leave_league", { p_league_id: id })}
      />

      {canManage && (league.status === "registration" || league.status === "pairing") && (
        <ManagerPanel league={league} members={members} allPlayers={allPlayers} busy={busy} onLoadPlayers={() => void loadAllPlayers()} rpc={rpc} />
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* Peserta / Klasemen */}
        <section className="overflow-hidden rounded-2xl border border-line bg-surface">
          <header className="flex items-baseline justify-between border-b border-line px-4 py-3">
            <h2 className="font-semibold">{league.status === "active" || league.status === "finished" ? "Klasemen" : "Peserta"}</h2>
            <span className="text-xs text-muted">
              {registered.length}/{league.max_players} peserta
              {rounds > 0 && ` · ${rounds} ronde`}
            </span>
          </header>
          {league.status === "active" || league.status === "finished" ? (
            <StandingsTable rows={standings} players={players} me={me} />
          ) : (
            <ol className="divide-y divide-line/60">
              {members.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">Belum ada peserta.</li>}
              {members.map((m, i) => (
                <li key={m.player_id} className={`flex items-center gap-3 px-4 py-2.5 ${m.player_id === me ? "bg-gold/10" : ""}`}>
                  <span className="w-6 text-right text-sm text-muted tabular">{i + 1}.</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{players[m.player_id]?.display_name ?? "Pemain"}</div>
                    <div className="text-xs text-muted">@{players[m.player_id]?.username ?? "…"}</div>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void rpc("set_league_member", { p_league_id: id, p_player_id: m.player_id, p_member: false })}
                      className="rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-danger"
                      aria-label={`Keluarkan ${players[m.player_id]?.display_name ?? "pemain"}`}
                    >
                      ✕
                    </button>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Jadwal */}
        <section className="overflow-hidden rounded-2xl border border-line bg-surface">
          <header className="border-b border-line px-4 py-3">
            <h2 className="font-semibold">Jadwal</h2>
            {league.status === "pairing" && <p className="text-xs text-muted">Pratinjau — belum dipublikasikan, masih bisa diacak ulang.</p>}
          </header>
          <ScheduleList
            league={league}
            fixtures={fixtures}
            scheduledPlayers={scheduledPlayers}
            players={players}
            me={me}
            canManage={canManage}
            busy={busy}
            onReschedule={(fixtureId, iso) => void rpc("reschedule_fixture", { p_fixture_id: fixtureId, p_at: iso })}
          />
        </section>
      </div>

      {/* Mundur (liga berjalan) */}
      {league.status === "active" && myMember?.status === "registered" && (
        <section className="rounded-2xl border border-line p-4 text-sm">
          {confirmWithdraw ? (
            <div className="space-y-3">
              <p>
                Mundur dari liga? Jika Anda baru menyelesaikan kurang dari separuh pertandingan, <b>semua hasil Anda dibatalkan</b>.
                Jika sudah separuh atau lebih, hasil tetap dan sisa pertandingan dihitung kalah WO. Tidak bisa dibatalkan.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setConfirmWithdraw(false);
                    void rpc("withdraw_from_league", { p_league_id: id });
                  }}
                  className="rounded-lg bg-danger px-4 py-2.5 font-medium text-white"
                >
                  Ya, saya mundur
                </button>
                <button type="button" onClick={() => setConfirmWithdraw(false)} className="rounded-lg border border-line px-4 py-2.5">
                  Tidak
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmWithdraw(true)} className="text-muted hover:text-danger">
              Mundur dari liga…
            </button>
          )}
        </section>
      )}
    </div>
  );
}

function MyPanel({
  league,
  isMember,
  withdrawn,
  regOpen,
  full,
  busy,
  myNext,
  players,
  me,
  now,
  onJoin,
  onLeave,
}: {
  league: LeagueRow;
  isMember: boolean;
  withdrawn: boolean;
  regOpen: boolean;
  full: boolean;
  busy: boolean;
  myNext: FixtureRow | undefined;
  players: Record<string, PlayerInfo>;
  me: string;
  now: number | null;
  onJoin: () => void;
  onLeave: () => void;
}) {
  const box = "rounded-2xl border border-line bg-surface p-4";

  if (league.status === "cancelled") {
    return <div className={`${box} text-muted`}>Liga ini dibatalkan oleh pengelola.</div>;
  }

  if (league.status === "registration" || league.status === "pairing") {
    if (isMember) {
      return (
        <div className={`${box} flex flex-wrap items-center gap-3`}>
          <span className="text-2xl text-ok">✓</span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Anda terdaftar</div>
            <div className="text-sm text-muted">
              {league.status === "registration"
                ? `Pendaftaran ditutup ${formatDateTime(league.registration_until)}. Jadwal diacak setelahnya.`
                : "Jadwal sedang disusun pengelola. Anda akan melihatnya di bawah."}
            </div>
          </div>
          <button type="button" disabled={busy} onClick={onLeave} className="rounded-lg border border-line px-4 py-2.5 text-sm text-muted hover:text-danger">
            Batal daftar
          </button>
        </div>
      );
    }
    return (
      <div className={`${box} flex flex-wrap items-center gap-3`}>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{regOpen && !full ? "Pendaftaran dibuka" : "Pendaftaran ditutup"}</div>
          <div className="text-sm text-muted">
            {full
              ? "Kuota peserta sudah penuh."
              : regOpen
                ? `Daftar sebelum ${formatDateTime(league.registration_until)}.`
                : "Hubungi pengelola bila ingin ditambahkan."}
          </div>
        </div>
        <button
          type="button"
          disabled={busy || !regOpen || full}
          onClick={onJoin}
          className="w-full rounded-xl bg-gold px-5 py-3 font-semibold text-on-accent disabled:opacity-40 sm:w-auto"
        >
          Daftar ikut liga
        </button>
      </div>
    );
  }

  if (!isMember) return null;
  if (withdrawn) return <div className={`${box} text-muted`}>Anda sudah mundur dari liga ini.</div>;
  if (league.status === "finished" || !myNext) {
    return <div className={`${box} text-muted`}>Semua pertandingan Anda sudah selesai.</div>;
  }

  const opponentId = myNext.white_id === me ? myNext.black_id : myNext.white_id;
  const phase = now === null ? null : fixturePhase(myNext, league, now);
  return (
    <div className={`${box} border-gold/50`}>
      <div className="text-xs uppercase tracking-wider text-gold">Pertandingan Anda berikutnya · Ronde {myNext.round}</div>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-lg font-semibold">
            {myNext.white_id === me ? "♔ Putih" : "♚ Hitam"} vs {players[opponentId]?.display_name ?? "lawan"}
          </div>
          <div className="text-sm text-muted">
            {phase?.kind === "waiting_previous" &&
              (myNext.chain_after
                ? `Dibuka ${league.session_break_min} mnt setelah game Anda dan lawan sebelumnya selesai${
                    Date.parse(myNext.chain_after) > now! ? ` (paling cepat ${formatDateTime(myNext.chain_after)})` : ""
                  }.`
                : "Dimulai setelah ronde sebelumnya selesai.")}
            {phase?.kind === "before_open" && `Room dibuka dalam ${formatCountdown(phase.opensAt - now!)} · ${formatDateTime(myNext.scheduled_at!)}`}
            {phase?.kind === "open" &&
              (now! < phase.startsAt
                ? `Room dibuka! Mulai ${formatDateTime(myNext.scheduled_at!)}`
                : `Room dibuka! Batas hadir dalam ${formatCountdown(phase.deadline - now!)}`)}
            {phase?.kind === "playing" && "Sedang berlangsung."}
          </div>
        </div>
        <Link
          href={myNext.game_id ? `/game/${myNext.game_id}` : `/match/${myNext.id}`}
          className={`w-full rounded-xl px-5 py-3 text-center font-semibold sm:w-auto ${
            phase?.kind === "open" || phase?.kind === "playing" ? "bg-gold text-on-accent" : "border border-line"
          }`}
        >
          {phase?.kind === "playing" ? "Lanjutkan game →" : phase?.kind === "open" ? "Masuk room →" : "Lihat room"}
        </Link>
      </div>
    </div>
  );
}

function scheduleSummary(league: LeagueRow, fixtures: FixtureRow[]): string {
  const days = league.round_interval_days ?? 7;
  const every = days === 1 ? "tiap hari" : days === 7 ? "tiap minggu" : `tiap ${days} hari`;
  const rounds = fixtures.reduce((m, f) => Math.max(m, f.round), 0);
  if (league.rounds_per_night <= 1) return `ronde ${every}`;
  const nights = rounds > 0 ? ` · ${nightCount(rounds, league.rounds_per_night)} malam` : "";
  return `${league.rounds_per_night} ronde per malam, ${every}${nights}`;
}

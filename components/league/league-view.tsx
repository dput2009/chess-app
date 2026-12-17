"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useNow } from "@/lib/use-now";
import { useOrigin } from "@/lib/use-origin";
import { friendlyError, timeControlLabel, type PlayerInfo } from "@/lib/online";
import { computeStandings } from "@/lib/league/standings";
import { fixturePhase, formatCountdown, formatDateTime, formatDayMonth, nightCount } from "@/lib/league/time";
import {
  FIXTURE_COLUMNS,
  LEAGUE_COLUMNS,
  MEMBER_COLUMNS,
  type FixtureRow,
  type LeagueRow,
  type MemberRow,
} from "@/lib/league/types";
import { PushPrompt } from "@/components/push-prompt";
import { StatusBadge } from "./status-badge";
import { StandingsTable } from "./standings-table";
import { ScheduleList } from "./schedule-list";
import { ManagerPanel } from "./manager-panel";
import { ReopenRegistration } from "./reopen-registration";
import { Crosstable } from "./crosstable";
import { Avatar, Tabs, currentRound, isFinished } from "./league-ui";

function Stat({ label, value, total }: { label: string; value: string; total: number }) {
  return (
    <div className="rounded-xl border border-line/70 bg-ink/40 px-3 py-2">
      <div className="text-[11px] uppercase tracking-wider text-muted">{label}</div>
      <div className="font-display text-xl font-semibold tabular">
        {value}
        <span className="text-sm font-normal text-muted"> / {total}</span>
      </div>
    </div>
  );
}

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

  /** Jadwal ulang satu pertandingan. Mengembalikan penjelasan bila ditolak (mis. bentrok), null bila tersimpan. */
  async function reschedule(fixtureId: string, iso: string): Promise<string | null> {
    setBusy(true);
    const { error } = await supabase.rpc("reschedule_fixture", { p_fixture_id: fixtureId, p_at: iso });
    setBusy(false);
    void refetch();
    return error ? [friendlyError(error.message), error.details].filter(Boolean).join(" ") : null;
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
  const started = league.status === "active" || league.status === "finished";
  const liveRound = currentRound(fixtures);
  const doneCount = fixtures.filter(isFinished).length;
  const [tab, setTab] = useState<"standings" | "schedule" | "cross">(started ? "standings" : fixtures.length ? "schedule" : "standings");
  const [focusRound, setFocusRound] = useState<number | null>(null);
  const origin = useOrigin();
  const leagueUrl = origin ? `${origin}/league/${id}` : "";

  async function copyLink() {
    await navigator.clipboard.writeText(leagueUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  const btn = "inline-flex items-center gap-1.5 rounded-lg border border-line bg-ink/40 px-3 py-2 text-sm text-text/90 backdrop-blur transition hover:border-muted hover:text-text";
  const chip = "inline-flex items-center gap-1.5 rounded-full border border-line/80 bg-ink/40 px-2.5 py-1 text-xs text-text/85";

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 px-3 py-5 sm:px-4 sm:py-8">
      {/* Kepala */}
      <section className="relative overflow-hidden rounded-3xl border border-line bg-surface">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_220px_at_0%_0%,rgba(224,168,79,0.16),transparent_70%),radial-gradient(500px_260px_at_100%_100%,rgba(138,149,166,0.10),transparent_70%)]" />
        <div aria-hidden className="pointer-events-none absolute -right-6 -top-10 select-none font-display text-[180px] leading-none text-text/[0.05]">♛</div>
        <div className="relative p-5 sm:p-7">
          <Link href="/league" className="text-sm text-muted hover:text-text">← Semua liga</Link>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{league.name}</h1>
            <StatusBadge status={league.status} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className={chip}>⏱ {timeControlLabel(league.base_ms, league.inc_ms)}</span>
            <span className={chip}>🔁 {league.double_round_robin ? "Double round-robin" : "Round-robin"}</span>
            <span className={chip}>📅 {league.schedule_mode === "dated" ? scheduleSummary(league, fixtures) : "Satu sesi"}</span>
            {league.schedule_mode === "dated" && league.rounds_per_night > 1 && (
              <span className={chip}>☕ Jeda antar game {league.session_break_min} mnt</span>
            )}
            <span className={chip}>👤 {players[league.created_by]?.display_name ?? "—"}</span>
          </div>
          <p className="mt-3 text-sm text-muted">
            {league.schedule_mode === "dated" ? (league.rounds_per_night > 1 ? "Malam 1" : "Ronde 1") : "Sesi"}:{" "}
            <span className="text-text/90">{formatDateTime(league.first_round_at)}</span> · room dibuka {league.open_before_min} mnt sebelumnya ·
            toleransi {league.grace_min} mnt
          </p>
          {league.description && <p className="mt-2 max-w-2xl whitespace-pre-line text-sm">{league.description}</p>}

          {fixtures.length > 0 && (
            <div className="mt-5 grid grid-cols-3 gap-3 sm:max-w-xl">
              <Stat label="Ronde" value={`${liveRound ?? 0}`} total={rounds} />
              <Stat label="Game selesai" value={`${doneCount}`} total={fixtures.length} />
              <Stat label="Peserta" value={`${registered.length}`} total={league.max_players} />
              <div className="col-span-3 h-1.5 overflow-hidden rounded-full bg-ink/60">
                <div className="h-full rounded-full bg-gradient-to-r from-gold/70 to-gold-strong transition-all" style={{ width: `${(doneCount / fixtures.length) * 100}%` }} />
              </div>
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={copyLink} className={btn}>
              🔗 {copied ? "Tersalin" : "Salin tautan"}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Ikut liga catur "${league.name}" di Bidak: ${leagueUrl}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={btn}
            >
              💬 WhatsApp
            </a>
            {myMember && fixtures.length > 0 && league.status !== "cancelled" && (
              <a href={`/league/${id}/calendar`} className={btn} title="Unduh jadwal Anda ke kalender HP/laptop">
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

      {myMember?.status === "registered" && league.status !== "finished" && league.status !== "cancelled" && <PushPrompt />}

      {canManage && (league.status === "registration" || league.status === "pairing") && (
        <ManagerPanel league={league} members={members} allPlayers={allPlayers} busy={busy} onLoadPlayers={() => void loadAllPlayers()} rpc={rpc} />
      )}

      {/* Terlanjur dipublikasikan: masih bisa dibuka lagi selama belum ada room yang dibuka */}
      {canManage && league.status === "active" && fixtures.every((f) => f.status === "scheduled") && (
        <section className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="font-semibold">Panel pengelola</h2>
          <p className="mt-0.5 mb-3 text-xs text-muted">Jadwal sudah dipublikasikan dan pendaftaran tertutup. Bisa dibuka lagi sampai room pertama dibuka.</p>
          <ReopenRegistration league={league} busy={busy} rpc={rpc} />
        </section>
      )}

      <Tabs
        value={tab}
        onChange={(t) => {
          setTab(t);
          setFocusRound(null);
        }}
        items={[
          { key: "standings", label: started ? "Klasemen" : "Peserta", hint: `${registered.length}` },
          { key: "schedule", label: "Jadwal", hint: rounds > 0 ? `${rounds} ronde` : undefined },
          ...(fixtures.length > 0 ? [{ key: "cross" as const, label: "Tabel silang" }] : []),
        ]}
      />

      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        {tab === "standings" &&
          (started ? (
            <StandingsTable rows={standings} players={players} fixtures={fixtures} me={me} />
          ) : (
            <ol className="divide-y divide-line/60">
              {members.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted">Belum ada peserta.</li>}
              {members.map((m, i) => (
                <li key={m.player_id} className={`flex items-center gap-3 px-4 py-3 ${m.player_id === me ? "bg-gold/[0.07]" : ""}`}>
                  <span className="w-6 text-right text-sm text-muted tabular">{i + 1}</span>
                  <Avatar player={players[m.player_id]} />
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
          ))}

        {tab === "schedule" && (
          <>
            {league.status === "pairing" && (
              <p className="border-b border-line bg-gold/[0.06] px-4 py-2.5 text-xs text-gold">Pratinjau — belum dipublikasikan, masih bisa diacak ulang.</p>
            )}
            <ScheduleList
              league={league}
              fixtures={fixtures}
              scheduledPlayers={scheduledPlayers}
              players={players}
              me={me}
              canManage={canManage}
              busy={busy}
              focusRound={focusRound}
              onReschedule={reschedule}
            />
          </>
        )}

        {tab === "cross" && (
          <Crosstable
            rows={standings}
            fixtures={fixtures}
            players={players}
            me={me}
            onPickRound={(r) => {
              setFocusRound(r);
              setTab("schedule");
            }}
          />
        )}
      </section>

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
  const iAmWhite = myNext.white_id === me;
  const hot = phase?.kind === "open" || phase?.kind === "playing";
  return (
    <div className={`relative overflow-hidden rounded-2xl border p-4 sm:p-5 ${hot ? "border-gold/70 bg-gold/[0.08]" : "border-gold/40 bg-surface"}`}>
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(420px_160px_at_50%_0%,rgba(224,168,79,0.12),transparent_70%)]" />
      <div className="relative flex items-center justify-between gap-2 text-xs uppercase tracking-wider">
        <span className="text-gold">{hot && <span className="mr-1.5 inline-block size-2 animate-pulse rounded-full bg-gold align-middle" />}Pertandingan Anda berikutnya</span>
        <span className="text-muted">Ronde {myNext.round}</span>
      </div>
      <div className="relative mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className="flex min-w-0 flex-col items-center gap-2 text-center">
          <Avatar player={players[me]} size="lg" />
          <div className="min-w-0">
            <div className="truncate font-semibold">Anda</div>
            <div className="text-xs text-muted">{iAmWhite ? "♔ Putih" : "♚ Hitam"}</div>
          </div>
        </div>
        <div className="font-display text-2xl font-semibold text-muted">vs</div>
        <div className="flex min-w-0 flex-col items-center gap-2 text-center">
          <Avatar player={players[opponentId]} size="lg" />
          <div className="w-full min-w-0">
            <div className="truncate font-semibold">{players[opponentId]?.display_name ?? "Lawan"}</div>
            <div className="text-xs text-muted">{iAmWhite ? "♚ Hitam" : "♔ Putih"}</div>
          </div>
        </div>
      </div>
      <div className="relative mt-4 flex flex-col items-center gap-3 border-t border-line/60 pt-4 sm:flex-row">
        <div className="min-w-0 flex-1 text-center text-sm text-muted sm:text-left">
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
  const off = league.off_dates.length > 0 ? ` · libur ${league.off_dates.map(formatDayMonth).join(", ")}` : "";
  if (league.rounds_per_night <= 1) return `Ronde ${every}${off}`;
  const nights = rounds > 0 ? ` · ${nightCount(rounds, league.rounds_per_night)} malam` : "";
  return `${league.rounds_per_night} game per pemain per malam, ${every}${nights}${off}`;
}

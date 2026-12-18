"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useGameSounds } from "@/lib/use-game-sounds";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Chess, type Move } from "chess.js";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { BoardThemePicker } from "./board-theme-picker";
import { ChessBoardView, type BoardMove } from "./chess-board-view";
import { ChessClock } from "./chess-clock";
import { GameComments } from "./game-comments";
import { MoveList } from "./move-list";
import { PlayerBar } from "./player-bar";
import { createClient } from "@/lib/supabase/client";
import { useOrigin } from "@/lib/use-origin";
import { useAwayTime } from "@/lib/use-away-time";
import { useWakeLock } from "@/lib/use-wake-lock";
import { replayPgn } from "@/lib/chess/pgn";
import { repetitionCount } from "@/lib/chess/repetition";
import { materialInfo } from "@/lib/chess/material";
import { clockState, formatClock, sideToMove } from "@/lib/chess/clock";
import { describeOutcome } from "@/lib/chess/status";
import {
  ABANDON_MS,
  DRAW_OFFER_MIN_MOVE,
  DRAW_OFFER_MIN_PLY,
  GAME_COLUMNS,
  friendlyError,
  newerGame,
  timeControlLabel,
  type GameRow,
  type PlayerInfo,
} from "@/lib/online";

export interface LeagueInfo {
  id: string;
  name: string;
  round: number;
}

interface Props {
  initial: GameRow;
  /** Jam server (ms) saat halaman dirender, untuk tampilan jam di render pertama. */
  renderedAt: number;
  me: string;
  players: Record<string, PlayerInfo>;
  /** Diisi bila game ini pertandingan liga (tanpa batal/rematch, langkah pertama ≤ 2 menit). */
  league?: LeagueInfo | null;
  /** Pembuat game (di liga: pengelola liga) atau admin: boleh menyalakan/mematikan & menghapus komentar. */
  canModerate?: boolean;
}

/** Batas langkah pertama di game liga (sama dengan private.league_tick). */
const FIRST_MOVE_MS = 120_000;
/** Masa berlaku tautan tantangan (sama dengan private.challenge_ttl). */
const CHALLENGE_TTL_MS = 3_600_000;
/** Batas tunggu jawaban game-move (biasanya < 1 dtk) dan jumlah percobaan kirim. */
const MOVE_TIMEOUT_MS = 6_000;
const MOVE_ATTEMPTS = 2;
const FETCH_TIMEOUT_MS = 6_000;
/** Cek ulang ke server: cepat saat menunggu lawan atau realtime putus, lambat selain itu. */
const POLL_FAST_MS = 3_000;
const POLL_SLOW_MS = 10_000;
/** Denyut pemain saat gilirannya sendiri (server memakainya untuk aturan terputus 60 detik). */
const HEARTBEAT_MS = 5_000;
/** Baru tampilkan peringatan terputus setelah beberapa denyut terlewat. */
const AWAY_WARN_MS = 20_000;
const clockFmt = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

/** Sinyal batal setelah `ms`. AbortSignal.timeout belum ada di Safari < 16 (iOS 15). */
function timeoutSignal(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

type Optimistic = { basePly: number; fen: string; from: string; to: string } | null;

export function OnlineGame({ initial, renderedAt, me, players: initialPlayers, league = null, canModerate = false }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [game, setGame] = useState<GameRow>(initial);
  const [players, setPlayers] = useState(initialPlayers);
  const [rematch, setRematch] = useState<GameRow | null>(null);
  const [optimistic, setOptimistic] = useState<Optimistic>(null);
  const [offset, setOffset] = useState(0); // jam server − jam perangkat
  // Render pertama memakai jam server yang sama di server dan browser; Date.now() di sini membuat
  // teks jam berbeda saat hidrasi (React #418). Jam perangkat mengambil alih setelah terpasang.
  const [now, setNow] = useState(renderedAt);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [live, setLive] = useState<"connecting" | "online" | "offline">("connecting");
  const [flipped, setFlipped] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sessionLost, setSessionLost] = useState(false);
  const [present, setPresent] = useState<string[]>([]); // id pengguna yang sedang membuka halaman ini
  const claimedPly = useRef<number | null>(null);
  const touchedFirstMove = useRef<number | null>(null);

  const id = game.id;
  const myColor: "w" | "b" | null = game.white_id === me ? "w" : game.black_id === me ? "b" : null;
  const isPlayer = myColor !== null;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3500);
  }, []);

  /** Baca baris game terbaru. Dibatasi waktu supaya jaringan macet tidak menumpuk permintaan. */
  const fetchGame = useCallback(async (): Promise<GameRow | null> => {
    const { data } = await supabase
      .from("games")
      .select(GAME_COLUMNS)
      .eq("id", id)
      .abortSignal(timeoutSignal(FETCH_TIMEOUT_MS))
      .maybeSingle();
    return (data as GameRow | null) ?? null;
  }, [id, supabase]);

  const refetch = useCallback(async () => {
    const data = await fetchGame();
    if (data) setGame((prev) => newerGame(prev, data));
  }, [fetchGame]);

  // Cek ringan berkala: hanya tiga kolom kecil; baris lengkap (PGN) diambil bila ada yang berubah.
  const gameRef = useRef(game);
  useEffect(() => {
    gameRef.current = game;
  }, [game]);
  // Pemain di game aktif memakai RPC game_pulse: sekaligus menjadi denyut "saya masih tersambung"
  // dan memeriksa lawan yang terputus saat gilirannya. Penonton cukup membaca tiga kolom itu.
  const [pulseInfo, setPulseInfo] = useState<{ okAt: number; oppSeenAt: number | null } | null>(null);
  const pulse = useCallback(async () => {
    const cur = gameRef.current;
    const playing = cur.status === "active" && (cur.white_id === me || cur.black_id === me);
    type Brief = { ply: number; status: string; draw_offer_by: string | null };
    let data: Brief | null = null;
    if (playing) {
      const res = await supabase.rpc("game_pulse", { p_game_id: id }).abortSignal(timeoutSignal(FETCH_TIMEOUT_MS));
      const d = res.data as (Brief & { opp_seen_at: string | null }) | null;
      if (!res.error && d) {
        data = d;
        setPulseInfo({ okAt: Date.now(), oppSeenAt: d.opp_seen_at ? Date.parse(d.opp_seen_at) : null });
      }
    } else {
      const res = await supabase
        .from("games")
        .select("ply, status, draw_offer_by")
        .eq("id", id)
        .abortSignal(timeoutSignal(FETCH_TIMEOUT_MS))
        .maybeSingle();
      data = res.data;
    }
    const latest = gameRef.current;
    if (data && (data.ply !== latest.ply || data.status !== latest.status || data.draw_offer_by !== latest.draw_offer_by)) {
      await refetch();
    }
  }, [id, me, refetch, supabase]);

  // --- Sesi login -------------------------------------------------------------
  // Sesi bisa dicabut dari luar (keluar di perangkat lain, token kedaluwarsa saat HP tidur).
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setSessionLost(true);
    });
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  /** Panggil Edge Function game-move; bila 401, segarkan sesi lalu coba sekali lagi. */
  const callGameMove = useCallback(
    async (body: Record<string, unknown>) => {
      const invoke = (token?: string) =>
        supabase.functions.invoke("game-move", {
          body,
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          timeout: MOVE_TIMEOUT_MS,
        });
      const is401 = (e: unknown) => e instanceof FunctionsHttpError && e.context.status === 401;

      let res = await invoke();
      if (!is401(res.error)) return res;
      const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
      if (refreshErr || !refreshed.session) {
        setSessionLost(true);
        return res;
      }
      res = await invoke(refreshed.session.access_token);
      if (is401(res.error)) setSessionLost(true);
      return res;
    },
    [supabase],
  );

  // --- Sinkronisasi jam perangkat dengan server -----------------------------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const t0 = Date.now();
        const res = await fetch("/api/time", { cache: "no-store" });
        const { now: server } = (await res.json()) as { now: number };
        const t1 = Date.now();
        if (!cancelled) setOffset(server - (t0 + t1) / 2);
      } catch {
        /* tetap pakai jam perangkat */
      }
      if (!cancelled) setNow(Date.now());
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // --- Realtime: perubahan game ini + rematch -------------------------------
  useEffect(() => {
    const channel = supabase
      .channel(`game:${id}`, { config: { presence: { key: me } } })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${id}` }, (p) =>
        setGame((prev) => newerGame(prev, p.new as GameRow)),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "games", filter: `rematch_of=eq.${id}` }, (p) =>
        setRematch(p.new as GameRow),
      )
      .on("presence", { event: "sync" }, () => setPresent(Object.keys(channel.presenceState())))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setLive("online");
          void channel.track({ online: true });
          void refetch(); // tangkap perubahan yang terlewat saat menyambung
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setLive("offline");
        }
      });

    const onVisible = () => {
      if (document.visibilityState === "visible") void refetch();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [id, me, refetch, supabase]);

  // Rematch yang sudah ada (mis. setelah muat ulang halaman)
  useEffect(() => {
    if (game.status !== "finished") return;
    void supabase
      .from("games")
      .select(GAME_COLUMNS)
      .eq("rematch_of", id)
      .maybeSingle()
      .then(({ data }) => data && setRematch(data as GameRow));
  }, [game.status, id, supabase]);

  // Pindah otomatis ke game rematch setelah diterima kedua pihak
  useEffect(() => {
    if (rematch?.status === "active" && (rematch.white_id === me || rematch.black_id === me)) {
      router.push(`/game/${rematch.id}`);
    }
  }, [me, rematch, router]);

  // Muat profil pemain yang baru bergabung dan penonton (nama & username saja, tanpa email)
  const requestedProfiles = useRef(new Set<string>());
  useEffect(() => {
    const missing = [game.white_id, game.black_id, ...present].filter(
      (p): p is string => Boolean(p) && !players[p!] && !requestedProfiles.current.has(p!),
    );
    if (missing.length === 0) return;
    for (const p of missing) requestedProfiles.current.add(p);
    void supabase
      .from("profiles")
      .select("id, display_name, username, avatar_url")
      .in("id", missing)
      .then(({ data }) => {
        if (data) setPlayers((prev) => ({ ...prev, ...Object.fromEntries(data.map((p) => [p.id, p as PlayerInfo])) }));
      });
  }, [game.black_id, game.white_id, players, present, supabase]);

  // --- Detak jam (hanya saat jam berjalan) ----------------------------------
  const running = game.status === "active" && game.ply >= 2 && Boolean(game.last_move_at);
  const firstMoveDeadline =
    league && game.status === "active" && game.ply < 2 && game.started_at
      ? Date.parse(game.last_move_at ?? game.started_at) + FIRST_MOVE_MS
      : null;
  const ticking = running || firstMoveDeadline !== null;
  useEffect(() => {
    if (!ticking) return;
    const t = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(t);
  }, [ticking]);

  // Liga: langkah pertama lewat batas → minta server memutuskan (kalah bagi yang belum melangkah)
  const firstMoveLeft = firstMoveDeadline === null ? null : firstMoveDeadline - (now + offset);
  useEffect(() => {
    if (!league || firstMoveLeft === null || firstMoveLeft > -2000 || touchedFirstMove.current === game.ply) return;
    touchedFirstMove.current = game.ply;
    void supabase.rpc("touch_league", { p_league_id: league.id }).then(() => refetch());
  }, [firstMoveLeft, game.ply, league, refetch, supabase]);

  const clocks = clockState(game, now + offset);

  // Klaim waktu habis ke server (server yang memutuskan)
  useEffect(() => {
    if (!isPlayer || !clocks.running) return;
    const remaining = clocks.running === "w" ? clocks.whiteMs : clocks.blackMs;
    if (remaining > -300 || claimedPly.current === game.ply) return; // toleransi latensi kecil
    claimedPly.current = game.ply;
    void callGameMove({ action: "claim_timeout", game_id: id }).then(
      ({ data }) => data?.game && setGame((prev) => newerGame(prev, data.game as GameRow)),
    );
  }, [callGameMove, clocks.blackMs, clocks.running, clocks.whiteMs, game.ply, id, isPlayer]);

  // --- Posisi & riwayat ------------------------------------------------------
  const parsed = useMemo((): { fens: string[]; history: Move[] } => {
    if (!game.pgn) return { fens: [game.fen], history: [] };
    try {
      const r = replayPgn(game.pgn);
      return { fens: r.fens, history: r.history };
    } catch {
      return { fens: [game.fen], history: [] };
    }
  }, [game.fen, game.pgn]);
  const history = parsed.history;
  const livePly = history.length;
  const activeOptimistic = optimistic && optimistic.basePly === game.ply ? optimistic : null;
  const shownPly = viewPly ?? livePly;
  const isLiveView = shownPly === livePly;
  const shownFen = isLiveView ? (activeOptimistic?.fen ?? game.fen) : parsed.fens[shownPly];
  const lastMove = isLiveView && activeOptimistic
    ? { from: activeOptimistic.from, to: activeOptimistic.to }
    : shownPly > 0
      ? { from: history[shownPly - 1].from, to: history[shownPly - 1].to }
      : null;
  const material = materialInfo(new Chess(shownFen));
  const repeated = game.status === "active" && isLiveView && !activeOptimistic ? repetitionCount(parsed.fens) : 0;
  useGameSounds({
    fen: activeOptimistic?.fen ?? game.fen,
    ply: game.ply + (activeOptimistic ? 1 : 0),
    started: game.status === "active" || game.status === "finished",
    resigned: game.status === "finished" && game.termination === "resign",
  });
  const turn = sideToMove(game.ply);
  const myTurn = game.status === "active" && myColor === turn && !activeOptimistic;
  // Fair-play: catat lama aplikasi tidak aktif selama giliran saya
  const readAwayMs = useAwayTime(myTurn, game.ply);

  // --- Jaring pengaman realtime ----------------------------------------------
  // Pembaruan realtime bisa terlewat (sambungan putus diam-diam, HP pindah jaringan, jeda sesaat
  // setelah berlangganan). Tanpa ini papan tertinggal sementara jam di server terus berjalan.
  useEffect(() => {
    if (game.status !== "active" && game.status !== "waiting") return;
    const playing = game.status === "active" && isPlayer;
    const every =
      game.status !== "active" ? POLL_SLOW_MS : !myTurn || live !== "online" ? POLL_FAST_MS : playing ? HEARTBEAT_MS : POLL_SLOW_MS;
    // Pemain tetap berdenyut walau tab tidak terlihat: yang dinilai sambungan ke server, bukan fokus.
    const t = window.setInterval(() => {
      if (playing || document.visibilityState === "visible") void pulse();
    }, every);
    const wake = () => void pulse();
    if (playing) wake(); // denyut pertama segera, supaya kehadiran tercatat sejak game dibuka
    window.addEventListener("online", wake);
    window.addEventListener("focus", wake);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("online", wake);
      window.removeEventListener("focus", wake);
    };
  }, [game.status, isPlayer, live, myTurn, pulse]);

  // Layar tetap menyala selama bermain (layar terkunci = browser berhenti = dianggap terputus).
  useWakeLock(isPlayer && game.status === "active");

  // --- Aturan terputus 60 detik (hanya saat giliran pemain yang terputus) ------
  const clockOn = game.status === "active" && game.ply >= 2 && Boolean(game.last_move_at);
  const whoMoves = clockOn && isPlayer ? (myColor === turn ? "me" : "opp") : null;
  // Lawan: dihitung dari denyut terakhirnya atau awal gilirannya, mana yang lebih baru (jam server).
  const oppAwayMs =
    whoMoves === "opp" && pulseInfo?.oppSeenAt != null
      ? now + offset - Math.max(pulseInfo.oppSeenAt, Date.parse(game.last_move_at!))
      : 0;
  const oppLeftMs = oppAwayMs >= AWAY_WARN_MS ? Math.max(0, ABANDON_MS - oppAwayMs) : null;
  // Saya: sejak denyut terakhir yang dijawab server.
  const myAwayMs = whoMoves === "me" && pulseInfo ? now - pulseInfo.okAt : 0;
  const myLeftMs = myAwayMs >= AWAY_WARN_MS ? Math.max(0, ABANDON_MS - myAwayMs) : null;
  const outcome = game.status === "finished" && game.result && game.termination
    ? { result: game.result, termination: game.termination }
    : null;

  const goTo = useCallback(
    (p: number) => {
      const c = Math.max(0, Math.min(livePly, p));
      setViewPly(c === livePly ? null : c);
    },
    [livePly],
  );

  // --- Kirim langkah --------------------------------------------------------
  // Permintaan yang tidak dijawab (jaringan macet) dibatasi waktu lalu dikirim ulang sekali.
  // Aman diulang: server menolak langkah kedua lewat expected_ply.
  async function submitMove(uci: string, basePly: number) {
    for (let attempt = 1; ; attempt++) {
      const { data, error } = await callGameMove({
        action: "move",
        game_id: id,
        uci,
        expected_ply: basePly,
        blur_ms: readAwayMs(basePly),
      });
      if (!error) {
        if (data?.game) setGame((prev) => newerGame(prev, data.game as GameRow));
        return;
      }
      if (error instanceof FunctionsHttpError) {
        const body: { error?: string; game?: GameRow } = await error.context.json().catch(() => ({}));
        setOptimistic(null);
        if (body.game) setGame((prev) => newerGame(prev, body.game!));
        else void refetch();
        // Kiriman pertama ternyata sudah masuk: bukan kesalahan pemain.
        const landed = attempt > 1 && body.error === "STALE_STATE";
        if (!landed) showToast(friendlyError(body.error ?? error.message));
        return;
      }
      // Tidak ada jawaban. Langkah mungkin sudah masuk: cek dulu sebelum mengirim ulang.
      const fresh = await fetchGame().catch(() => null);
      if (fresh && fresh.ply > basePly) {
        setGame((prev) => newerGame(prev, fresh));
        return;
      }
      if (attempt >= MOVE_ATTEMPTS) {
        setOptimistic(null);
        showToast("Langkah belum terkirim. Periksa koneksi, lalu coba lagi.");
        return;
      }
      showToast("Koneksi lambat — mengirim ulang langkah…");
    }
  }

  const onMove = ({ from, to, promotion }: BoardMove) => {
    if (!myTurn || !isLiveView) return false;
    const probe = new Chess(game.fen);
    try {
      const m = probe.move({ from, to, promotion });
      setOptimistic({ basePly: game.ply, fen: probe.fen(), from, to });
      void submitMove(m.lan, game.ply);
      return true;
    } catch {
      return false;
    }
  };

  // --- Aksi RPC -------------------------------------------------------------
  async function rpc(fn: string, args: Record<string, unknown>) {
    setBusy(true);
    const { data, error } = await supabase.rpc(fn, args);
    setBusy(false);
    if (error) showToast(friendlyError(error.message));
    else void refetch();
    return error ? null : data;
  }

  async function doRematch() {
    const newId = await rpc("create_rematch", { p_game_id: id });
    if (typeof newId === "string") {
      const { data } = await supabase.from("games").select(GAME_COLUMNS).eq("id", newId).maybeSingle();
      if (data) setRematch(data as GameRow);
    }
  }

  async function joinAsOpponent() {
    if (!game.invite_code) return;
    await rpc("join_challenge", { p_code: game.invite_code });
  }

  const origin = useOrigin();
  const inviteUrl =
    origin && game.invite_code ? `${origin}/join/${game.invite_code}` : "";

  async function copyInvite() {
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  // --- Tampilan --------------------------------------------------------------
  const orientation: "white" | "black" = (myColor === "b") !== flipped ? "black" : "white";
  const top = orientation === "white" ? "b" : "w";
  const bottom = top === "w" ? "b" : "w";
  const nameOf = (c: "w" | "b") => {
    const pid = c === "w" ? game.white_id : game.black_id;
    if (!pid) return "Menunggu lawan…";
    const p = players[pid];
    return (p?.display_name ?? "Pemain") + (pid === me ? " (Anda)" : "");
  };
  const bar = (c: "w" | "b") => (
    <PlayerBar
      name={nameOf(c)}
      subtitle={(() => {
        const pid = c === "w" ? game.white_id : game.black_id;
        return pid && players[pid] ? `@${players[pid].username}` : undefined;
      })()}
      color={c}
      captured={material.captured[c]}
      advantage={c === "w" ? material.diff : -material.diff}
      active={game.status === "active" && turn === c}
      notice={(() => {
        const left = !isPlayer ? null : c === myColor ? myLeftMs : oppLeftMs;
        return left === null ? undefined : <AwayCountdown ms={left} who={nameOf(c)} />;
      })()}
      clock={
        <ChessClock
          ms={c === "w" ? clocks.whiteMs : clocks.blackMs}
          running={clocks.running === c}
          show={game.status !== "waiting"}
        />
      }
    />
  );

  const watcherIds = present.filter((u) => u !== game.white_id && u !== game.black_id);
  const expiresAt = Date.parse(game.created_at) + CHALLENGE_TTL_MS;
  const inviteExpired = game.status === "waiting" && now + offset > expiresAt;
  const expired = game.status === "aborted" && game.termination === "expired";
  const knownNames = Object.fromEntries(Object.entries(players).map(([k, p]) => [k, p.display_name]));

  const opponentOfferedDraw = Boolean(game.draw_offer_by) && game.draw_offer_by !== me && isPlayer;
  const iOfferedDraw = game.draw_offer_by === me;

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-3 px-2 py-2 sm:px-3 sm:py-4 phone-land:grid-cols-[auto_minmax(0,1fr)] phone-land:py-2 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6 lg:px-4 lg:py-6">
      <section className="mx-auto w-full min-w-0 max-w-[min(100%,calc(100dvh-10rem))] phone-land:w-[calc(100dvh-8rem)] phone-land:max-w-none">
        {sessionLost && (
          <div role="alert" className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-danger/50 bg-danger/10 px-3 py-2.5 text-sm">
            <span className="flex-1">
              Sesi login Anda berakhir (mungkin Anda menekan Keluar di perangkat lain). Langkah tidak bisa dikirim.
            </span>
            <a href={`/login?next=/game/${id}`} className="shrink-0 rounded-lg bg-gold px-3 py-2 font-medium text-on-accent">
              Masuk lagi
            </a>
          </div>
        )}
        {bar(top)}
        <div className="relative">
          <ChessBoardView
            fen={shownFen}
            orientation={orientation}
            movableColor={myTurn && isLiveView ? myColor : null}
            lastMove={lastMove}
            onMove={onMove}
            outcome={isLiveView ? outcome : null}
            celebrate={myColor !== null && outcome?.result === (myColor === "w" ? "1-0" : "0-1")}
          />
          {!isLiveView && (
            <button
              type="button"
              onClick={() => setViewPly(null)}
              className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-gold px-4 py-1.5 text-sm font-medium text-on-accent shadow-lg"
            >
              Kembali ke posisi terkini
            </button>
          )}
          {toast && (
            <div role="status" className="absolute top-3 left-1/2 z-20 -translate-x-1/2 rounded-full bg-ink/90 px-4 py-2 text-sm shadow-lg ring-1 ring-line">
              {toast}
            </div>
          )}
        </div>
        {bar(bottom)}
        {game.status === "active" && game.ply < 2 && (
          <p className="flex items-center gap-2 rounded-xl border border-gold/40 bg-gold/10 px-3 py-2 text-sm">
            <span aria-hidden>⏱</span>
            <span>
              Jam belum berjalan — mulai setelah Putih dan Hitam masing-masing melangkah sekali.{" "}
              <b>{turn === "w" ? "Giliran Putih." : "Giliran Hitam."}</b>
              {firstMoveLeft !== null && (
                <>
                  {" "}
                  Game liga: langkah pertama wajib dalam{" "}
                  <b className={firstMoveLeft < 30_000 ? "text-danger" : ""}>{formatClock(Math.max(0, firstMoveLeft))}</b>, atau kalah.
                </>
              )}
            </span>
          </p>
        )}
        {repeated === 2 && (
          <p role="status" className="px-1 text-xs font-medium text-gold">
            ⟳ Posisi ini sudah muncul 2× — bila terulang lagi, remis otomatis.
          </p>
        )}
        {myLeftMs !== null && (
          <p role="alert" className="rounded-xl border border-danger/50 bg-danger/10 px-3 py-2 text-sm">
            Koneksi ke server terputus. Bila tidak tersambung lagi dalam <b>{formatClock(myLeftMs)}</b>, Anda kalah otomatis.
          </p>
        )}
        {oppLeftMs !== null && (
          <p role="status" className="rounded-xl border border-gold/40 bg-gold/10 px-3 py-2 text-sm">
            Lawan tidak terhubung. Bila tidak kembali dalam <b>{formatClock(oppLeftMs)}</b>, Anda menang otomatis.
          </p>
        )}
        {isPlayer && game.status === "active" && (
          <p className="px-1 text-xs text-muted">
            Fair-play: lama aplikasi tidak aktif saat giliran Anda dicatat. Terputus dari server 1 menit saat giliran Anda =
            kalah otomatis.
          </p>
        )}
      </section>

      <aside className="flex min-h-0 min-w-0 flex-col overflow-x-hidden overflow-y-auto rounded-2xl border border-line bg-surface lg:max-h-[calc(100dvh-7rem)]">
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h1 className="font-semibold">
              {league ? `${league.name} · Ronde ${league.round}` : game.league_fixture_id ? "Liga" : "Tantang teman"} ·{" "}
              {timeControlLabel(game.base_ms, game.inc_ms)}
            </h1>
            <p className="text-xs text-muted">
              {game.status === "waiting" && "Menunggu lawan menerima tantangan"}
              {game.status === "active" && (game.ply < 2 ? "Jam berjalan setelah kedua pemain melangkah" : myTurn ? "Giliran Anda" : isPlayer ? "Giliran lawan" : "Sedang berlangsung")}
              {game.status === "finished" && "Permainan selesai"}
              {game.status === "aborted" && "Permainan dibatalkan"}
            </p>
          </div>
          <span
            title={live === "online" ? "Tersambung realtime" : "Menyambungkan…"}
            className={`mt-1.5 size-2.5 shrink-0 rounded-full ${live === "online" ? "bg-ok" : live === "offline" ? "bg-danger" : "animate-pulse bg-gold"}`}
          />
        </div>

        {/* Selalu ada selama game berjalan, supaya tombol di bawahnya tidak bergeser saat penonton datang atau pergi */}
        {(game.status === "active" || (game.status === "finished" && watcherIds.length > 0)) && (
          <Watchers ids={watcherIds} players={players} me={me} />
        )}

        {/* Menunggu lawan: bagikan undangan */}
        {game.status === "waiting" && isPlayer && (
          <div className="space-y-3 border-b border-line p-4">
            <p className="text-sm text-muted">Bagikan tautan ini ke teman Anda:</p>
            <p className={`text-xs ${inviteExpired ? "text-danger" : "text-muted"}`}>
              {inviteExpired
                ? "Tautan sudah kedaluwarsa dan akan dibatalkan otomatis. Buat tantangan baru."
                : `Berlaku sampai pukul ${clockFmt.format(expiresAt)} WIB, untuk 1 game.`}
            </p>
            <div className="flex gap-2">
              <input
                readOnly
                value={inviteUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 py-2.5 font-mono text-base sm:py-2 sm:text-xs"
              />
              <button type="button" onClick={copyInvite} className="min-h-11 shrink-0 rounded-lg bg-gold px-4 text-sm font-medium text-on-accent sm:min-h-0 sm:px-3">
                {copied ? "✓" : "Salin"}
              </button>
            </div>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Ayo main catur di Bidak (${timeControlLabel(game.base_ms, game.inc_ms)}): ${inviteUrl}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-lg border border-line bg-surface-2 px-3 py-3 text-center text-sm transition hover:border-ok/60 sm:py-2"
            >
              Kirim lewat WhatsApp
            </a>
            <button
              type="button"
              disabled={busy}
              onClick={() => void rpc("abort_game", { p_game_id: id })}
              className="w-full rounded-lg px-3 py-2 text-sm text-muted transition hover:bg-surface-2 hover:text-danger"
            >
              Batalkan tantangan
            </button>
          </div>
        )}
        {game.status === "waiting" && !isPlayer && (
          <div className="border-b border-line p-4">
            <button
              type="button"
              disabled={busy}
              onClick={joinAsOpponent}
              className="w-full rounded-xl bg-gold px-3 py-2.5 font-medium text-on-accent"
            >
              Terima tantangan
            </button>
          </div>
        )}

        {/* Hasil */}
        {(outcome || game.status === "aborted") && (
          <div className="border-b border-line bg-gold/10 px-4 py-3">
            <div className="text-xs uppercase tracking-wider text-gold">
              {outcome ? `Permainan selesai · ${outcome.result}` : expired ? "Kedaluwarsa" : "Dibatalkan"}
            </div>
            <div className="mt-0.5 font-medium">
              {outcome
                ? describeOutcome(outcome)
                : expired
                  ? "Tantangan tidak diterima dalam 1 jam."
                  : "Game dibatalkan sebelum kedua pemain melangkah."}
            </div>
            {outcome && myColor && (
              <div className="mt-1 text-sm">
                {outcome.result === "1/2-1/2"
                  ? "Remis."
                  : (outcome.result === "1-0") === (myColor === "w")
                    ? "🎉 Anda menang!"
                    : "Anda kalah. Coba lagi?"}
              </div>
            )}
          </div>
        )}

        {/* Liga: game saya berikutnya malam ini */}
        {game.status === "finished" && isPlayer && league && <NextLeagueGame leagueId={league.id} me={me} />}

        {/* Tawaran remis dari lawan */}
        {game.status === "active" && opponentOfferedDraw && (
          <div className="flex items-center gap-2 border-b border-line bg-surface-2 px-4 py-3 text-sm">
            <span className="flex-1">Lawan menawarkan remis</span>
            <button type="button" disabled={busy} onClick={() => void rpc("offer_draw", { p_game_id: id })} className="rounded-lg bg-ok px-4 py-2.5 font-medium text-on-accent sm:px-3 sm:py-1.5">
              Terima
            </button>
            <button type="button" disabled={busy} onClick={() => void rpc("decline_draw", { p_game_id: id })} className="rounded-lg border border-line px-4 py-2.5 sm:px-3 sm:py-1.5">
              Tolak
            </button>
          </div>
        )}

        {/* HP: strip horizontal ringkas; desktop: daftar vertikal */}
        <div className="border-b border-line lg:hidden">
          <MoveList variant="strip" sans={history.map((m) => m.san)} viewPly={shownPly} onSelectPly={goTo} />
        </div>
        <div className="hidden min-h-40 flex-1 overflow-y-auto py-2 lg:block">
          <MoveList sans={history.map((m) => m.san)} viewPly={shownPly} onSelectPly={goTo} />
        </div>

        <div className="grid grid-cols-4 gap-1 border-t border-line p-2">
          {(
            [
              ["Awal", "⏮", 0, shownPly === 0],
              ["Sebelumnya", "◀", shownPly - 1, shownPly === 0],
              ["Berikutnya", "▶", shownPly + 1, isLiveView],
              ["Terkini", "⏭", livePly, isLiveView],
            ] as const
          ).map(([label, icon, target, disabled]) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              title={label}
              onClick={() => goTo(target)}
              disabled={disabled}
              className="rounded-lg py-3 text-lg text-muted transition hover:bg-surface-2 hover:text-text disabled:opacity-30 lg:py-2 lg:text-base"
            >
              {icon}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-line p-3 text-sm">
          <BoardThemePicker className="order-last col-span-2" />
          <button type="button" onClick={() => setFlipped((f) => !f)} className={btn}>
            ⇅ Balik papan
          </button>

          {game.status === "active" && isPlayer && game.ply < 2 && !game.league_fixture_id && (
            <button type="button" disabled={busy} onClick={() => void rpc("abort_game", { p_game_id: id })} className={btn}>
              ✕ Batalkan game
            </button>
          )}

          {game.status === "active" && isPlayer && game.ply >= 2 && (
            <button
              type="button"
              disabled={busy || iOfferedDraw || game.ply < DRAW_OFFER_MIN_PLY}
              onClick={() => void rpc("offer_draw", { p_game_id: id })}
              title={game.ply < DRAW_OFFER_MIN_PLY ? `Remis kesepakatan mulai langkah ke-${DRAW_OFFER_MIN_MOVE}` : undefined}
              className={btn}
            >
              {iOfferedDraw
                ? "½ Remis ditawarkan"
                : game.ply < DRAW_OFFER_MIN_PLY
                  ? `½ Remis mulai langkah ${DRAW_OFFER_MIN_MOVE}`
                  : "½ Tawarkan remis"}
            </button>
          )}

          {game.status === "active" && isPlayer && game.ply >= 2 && (
            confirmResign ? (
              <div className="col-span-2 flex items-center gap-2 rounded-xl border border-danger/50 bg-danger/10 p-2">
                <span className="flex-1 pl-1">🏳️ Yakin menyerah?</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setConfirmResign(false);
                    void rpc("resign_game", { p_game_id: id });
                  }}
                  className="rounded-lg bg-danger px-4 py-2.5 font-medium text-white sm:px-3 sm:py-1.5"
                >
                  Ya
                </button>
                <button type="button" onClick={() => setConfirmResign(false)} className="rounded-lg border border-line px-4 py-2.5 sm:px-3 sm:py-1.5">
                  Tidak
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmResign(true)} className={`${btn} col-span-2 hover:border-danger/60 hover:text-danger`}>
                🏳️ Menyerah
              </button>
            )
          )}

          {game.status === "finished" && isPlayer && !game.league_fixture_id && (
            <RematchButton rematch={rematch} me={me} busy={busy} onRematch={doRematch} />
          )}

          {game.status === "finished" && (isPlayer || league) && (
            <Link href={`/history/online/${id}`} className={`${btn} col-span-2 text-center`}>
              Lihat ulang &amp; analisis
            </Link>
          )}

          {(game.status === "finished" || game.status === "aborted") && (
            <Link href={league ? `/league/${league.id}` : "/challenge"} className={`${btn} col-span-2 text-center`}>
              {league ? "← Kembali ke liga" : "Tantangan baru"}
            </Link>
          )}
        </div>
        {!isPlayer && game.status !== "waiting" && (
          <p className="border-t border-line px-4 py-2 text-center text-xs text-muted">Anda menonton game ini.</p>
        )}
        {(game.status === "active" || game.status === "finished") && (
          <GameComments
            gameId={id}
            me={me}
            status={game.status}
            enabled={game.comments_enabled}
            canModerate={canModerate}
            whiteId={game.white_id}
            blackId={game.black_id}
            knownNames={knownNames}
            onSettingChanged={() => void refetch()}
          />
        )}
      </aside>
    </div>
  );
}

const btn = "rounded-xl border border-line bg-surface-2 px-3 py-3 text-left transition hover:border-muted disabled:opacity-40 lg:py-2";

function RematchButton({
  rematch,
  me,
  busy,
  onRematch,
}: {
  rematch: GameRow | null;
  me: string;
  busy: boolean;
  onRematch: () => void;
}) {
  if (rematch && rematch.status === "waiting" && rematch.created_by === me) {
    return <div className="col-span-2 rounded-xl border border-line px-3 py-2 text-center text-muted">Menunggu lawan menerima rematch…</div>;
  }
  if (rematch && rematch.status === "waiting" && rematch.created_by !== me) {
    return (
      <button type="button" disabled={busy} onClick={onRematch} className="col-span-2 rounded-xl bg-gold px-3 py-2.5 font-medium text-on-accent">
        Lawan mengajak rematch — Terima
      </button>
    );
  }
  if (rematch && rematch.status === "aborted") {
    return <div className="col-span-2 rounded-xl border border-line px-3 py-2 text-center text-muted">Rematch dibatalkan</div>;
  }
  return (
    <button type="button" disabled={busy} onClick={onRematch} className="col-span-2 rounded-xl bg-gold px-3 py-2.5 font-medium text-on-accent">
      ↻ Rematch (warna ditukar)
    </button>
  );
}

function WatcherAvatar({ player, className }: { player: PlayerInfo | undefined; className: string }) {
  return player?.avatar_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={player.avatar_url} alt="" referrerPolicy="no-referrer" className={`shrink-0 rounded-full border border-line ${className}`} />
  ) : (
    <span className={`grid shrink-0 place-items-center rounded-full border border-line bg-surface-2 text-xs ${className}`}>
      {(player?.display_name ?? "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Baris "👁 N menonton: nama, nama". Diketuk → daftar lengkap. Data dari presence realtime. */
function Watchers({ ids, players, me }: { ids: string[]; players: Record<string, PlayerInfo>; me: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (ids.length === 0) {
    return <p className="flex h-11 shrink-0 items-center border-b border-line px-4 text-xs text-muted">👁 Belum ada penonton</p>;
  }

  const list = ids
    .map((id) => ({ id, p: players[id] }))
    .sort((a, b) => (a.p?.display_name ?? "~").localeCompare(b.p?.display_name ?? "~", "id"));
  const names = list.map(({ id, p }) => (p?.display_name ?? "Memuat…") + (id === me ? " (Anda)" : "")).join(", ");

  return (
    <div ref={root} className="relative shrink-0 border-b border-line">
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="watchers-list"
        title={`Sedang menonton: ${names}`}
        className="flex h-11 w-full items-center gap-2 px-4 text-left text-xs transition hover:bg-surface-2"
      >
        <span className="shrink-0 text-muted">👁 {ids.length} menonton</span>
        <span className="flex shrink-0 -space-x-1.5" aria-hidden>
          {list.slice(0, 3).map(({ id, p }) => (
            <WatcherAvatar key={id} player={p} className="size-6" />
          ))}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm">{names}</span>
        <span aria-hidden className="shrink-0 text-muted">
          {open ? "▴" : "▾"}
        </span>
      </button>
      {open && (
        <div
          id="watchers-list"
          className="absolute inset-x-2 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-2xl shadow-black/50"
        >
          <ul>
            {list.map(({ id, p }) => (
              <li key={id} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2">
                <WatcherAvatar player={p} className="size-7" />
                <span className="min-w-0">
                  <span className="block truncate text-sm">
                    {p?.display_name ?? "Memuat…"}
                    {id === me && <span className="text-muted"> (Anda)</span>}
                  </span>
                  {p && <span className="block truncate text-xs text-muted">@{p.username}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Hitung mundur di kartu pemain yang terputus: sisa waktu sebelum ia kalah otomatis. */
function AwayCountdown({ ms, who }: { ms: number; who: string }) {
  return (
    <div
      role="timer"
      aria-label={`${who} terputus, kalah otomatis dalam`}
      title="Terputus dari server. Bila hitungan habis, pemain ini kalah otomatis."
      className="shrink-0 rounded-lg border border-danger/60 bg-danger/10 px-2 py-1 text-center leading-tight"
    >
      <div className="text-[10px] font-medium uppercase tracking-wide text-danger">Terputus</div>
      <div className="font-mono text-sm font-semibold tabular">{formatClock(ms)}</div>
    </div>
  );
}

type NextFixture = { id: string; round: number; status: string; white_id: string; black_id: string; scheduled_at: string | null; chain_after: string | null };

/**
 * Setelah game liga selesai: tampilkan pertandingan saya berikutnya malam ini.
 * Room rangkaian dibuka server beberapa menit setelah kedua pemain bebas, jadi dicek ulang berkala.
 */
function NextLeagueGame({ leagueId, me }: { leagueId: string; me: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [next, setNext] = useState<NextFixture | null>(null);
  const [opponent, setOpponent] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    let tries = 0;
    async function load() {
      tries += 1;
      await supabase.rpc("touch_league", { p_league_id: leagueId });
      const { data } = await supabase
        .from("league_fixtures")
        .select("id, round, status, white_id, black_id, scheduled_at, chain_after")
        .eq("league_id", leagueId)
        .or(`white_id.eq.${me},black_id.eq.${me}`)
        .in("status", ["open", "playing", "scheduled"])
        .order("round")
        .limit(5);
      if (stopped) return;
      const list = (data ?? []) as NextFixture[];
      // Hanya yang terbuka, sedang dimainkan, atau dirangkai malam ini (bukan jadwal malam lain)
      const pick =
        list.find((f) => f.status === "open" || f.status === "playing") ??
        list.find((f) => f.status === "scheduled" && !f.scheduled_at && f.chain_after && Date.parse(f.chain_after) <= Date.now()) ??
        null;
      setNext(pick);
      if (pick) {
        const oppId = pick.white_id === me ? pick.black_id : pick.white_id;
        const { data: p } = await supabase.from("profiles").select("display_name").eq("id", oppId).maybeSingle();
        if (!stopped) setOpponent(p?.display_name ?? "lawan");
      }
    }
    void load();
    const t = window.setInterval(() => {
      if (tries >= 30) window.clearInterval(t); // ±5 menit
      else void load();
    }, 10_000);
    return () => {
      stopped = true;
      window.clearInterval(t);
    };
  }, [leagueId, me, supabase]);

  if (!next) return null;
  const color = next.white_id === me ? "♔ Putih" : "♚ Hitam";
  if (next.status === "scheduled") {
    return (
      <div className="border-b border-line px-4 py-3 text-sm">
        <div className="text-xs uppercase tracking-wider text-muted">Game berikutnya malam ini · Ronde {next.round}</div>
        <div className="mt-0.5">
          {color} vs <b>{opponent ?? "…"}</b> — room dibuka begitu lawan selesai dengan game sebelumnya.
        </div>
      </div>
    );
  }
  return (
    <div className="border-b border-line bg-gold/10 px-4 py-3">
      <div className="text-xs uppercase tracking-wider text-gold">Game berikutnya · Ronde {next.round}</div>
      <Link
        href={`/match/${next.id}`}
        className="mt-2 block rounded-xl bg-gold px-4 py-3 text-center font-semibold text-on-accent transition hover:bg-gold-strong"
      >
        {color} vs {opponent ?? "…"} — masuk room →
      </Link>
    </div>
  );
}

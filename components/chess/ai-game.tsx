"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useGameSounds } from "@/lib/use-game-sounds";
import Link from "next/link";
import { Chess } from "chess.js";
import { BoardThemePicker } from "./board-theme-picker";
import { ChessBoardView, type BoardMove } from "./chess-board-view";
import { MoveList } from "./move-list";
import { PlayerBar } from "./player-bar";
import { ActionBtn, NavBtn } from "./controls";
import { boardOutcome, describeOutcome, type GameOutcome } from "@/lib/chess/status";
import { materialInfo } from "@/lib/chess/material";
import { buildPgn, pgnDate, replayUci as replay } from "@/lib/chess/pgn";
import { createClient } from "@/lib/supabase/client";
import { AI_LEVELS, aiLevel } from "@/lib/engine/levels";
import { StockfishEngine } from "@/lib/engine/stockfish";
import { takebackLength } from "@/lib/engine/takeback";

type Color = "white" | "black";
type Setup = { level: number; color: Color };
type Saved = Setup & { moves: string[]; takebacks: number };
type SaveState = { status: "idle" | "saving" | "saved" | "error"; id?: string };
type EngineStatus = "loading" | "ready" | "error";

/** Game yang sedang berjalan disimpan di perangkat agar tidak hilang saat halaman dimuat ulang. */
const STORAGE_KEY = "bidak:ai-game";

function readSaved(raw: string): Saved | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<Saved>;
    const ok =
      typeof s.level === "number" &&
      s.level >= 1 &&
      s.level <= AI_LEVELS.length &&
      (s.color === "white" || s.color === "black") &&
      Array.isArray(s.moves) &&
      s.moves.every((m) => typeof m === "string");
    if (!ok) return null;
    // buang bila tidak lagi bisa dimainkan ulang dengan benar
    const { history } = replay(s.moves!);
    if (history.length !== s.moves!.length) return null;
    return { level: s.level!, color: s.color!, moves: s.moves!, takebacks: Number(s.takebacks) || 0 };
  } catch {
    return null;
  }
}

const subscribeStorage = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};

function makePgn(s: Setup, uci: string[], takebacks: number, outcome: GameOutcome | null, playerName: string) {
  const bot = `Komputer (level ${s.level})`;
  return buildPgn(uci, {
    Event: "Bidak — lawan komputer",
    Date: pgnDate(),
    White: s.color === "white" ? playerName : bot,
    Black: s.color === "black" ? playerName : bot,
    Result: outcome?.result ?? "*",
    ...(outcome ? { Termination: outcome.termination } : {}),
    ...(takebacks > 0 ? { Takebacks: String(takebacks) } : {}),
  });
}

export function AiGame({ playerName }: { playerName: string }) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [moves, setMoves] = useState<string[]>([]);
  const [takebacks, setTakebacks] = useState(0);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [manualOutcome, setManualOutcome] = useState<GameOutcome | null>(null);
  const [engineStatus, setEngineStatus] = useState<EngineStatus>("loading");
  const [save, setSave] = useState<SaveState>({ status: "idle" });
  const [copied, setCopied] = useState(false);
  const savingRef = useRef(false);
  const engineRef = useRef<StockfishEngine | null>(null);

  const savedRaw = useSyncExternalStore(subscribeStorage, () => localStorage.getItem(STORAGE_KEY) ?? "", () => "");
  const resumable = useMemo(() => readSaved(savedRaw), [savedRaw]);

  // --- Engine: satu Web Worker per sesi permainan (dibuat ulang bila level berganti) ----------
  const level = setup?.level ?? null;
  useEffect(() => {
    if (level === null) return;
    const engine = new StockfishEngine();
    engineRef.current = engine;
    let alive = true;
    engine
      .configure({ "Skill Level": aiLevel(level).skill })
      .then(() => engine.newGame())
      .then(
        () => alive && setEngineStatus("ready"),
        () => alive && setEngineStatus("error"),
      );
    return () => {
      alive = false;
      engine.terminate();
      if (engineRef.current === engine) engineRef.current = null;
    };
  }, [level]);

  // --- Posisi ----------------------------------------------------------------------------------
  const { game, fens } = useMemo(() => replay(moves), [moves]);
  const history = useMemo(() => game.history({ verbose: true }), [game]);
  const sans = history.map((m) => m.san);
  const outcome = manualOutcome ?? boardOutcome(game);
  const me = setup?.color === "black" ? "b" : "w";
  const turn = game.turn();
  const livePly = moves.length;
  const shownPly = viewPly ?? livePly;
  const isLive = shownPly === livePly;
  const shownFen = fens[shownPly];
  const material = materialInfo(useMemo(() => new Chess(shownFen), [shownFen]));
  const lastMove = shownPly > 0 ? { from: history[shownPly - 1].from, to: history[shownPly - 1].to } : null;
  const engineTurn = setup !== null && !outcome && turn !== me;
  const thinking = engineTurn && engineStatus === "ready";
  useGameSounds({ fen: fens[livePly], ply: livePly, started: setup !== null, resigned: outcome?.termination === "resign" });

  // --- Simpan ke Riwayat (sekali, saat selesai) ------------------------------------------------
  const saveGame = useCallback(
    async (s: Setup, uci: string[], tb: number, o: GameOutcome) => {
      if (savingRef.current) return;
      savingRef.current = true;
      setSave({ status: "saving" });
      const { data, error } = await createClient()
        .from("offline_games")
        .insert({
          mode: "ai",
          level: s.level,
          player_color: s.color,
          pgn: makePgn(s, uci, tb, o, playerName),
          result: o.result,
          termination: o.termination,
          ply_count: uci.length,
        })
        .select("id")
        .single();
      if (error) {
        savingRef.current = false;
        setSave({ status: "error" });
      } else {
        setSave({ status: "saved", id: data.id });
      }
    },
    [playerName],
  );

  /** Terapkan riwayat langkah baru + simpan progres di perangkat / simpan ke riwayat bila selesai. */
  const commit = useCallback(
    (s: Setup, next: string[], tb: number) => {
      setMoves(next);
      setViewPly(null);
      const ended = boardOutcome(replay(next).game);
      if (ended) {
        localStorage.removeItem(STORAGE_KEY);
        void saveGame(s, next, tb, ended);
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...s, moves: next, takebacks: tb } satisfies Saved));
      }
    },
    [saveGame],
  );

  // --- Giliran komputer ------------------------------------------------------------------------
  useEffect(() => {
    const engine = engineRef.current;
    if (!setup || !engineTurn || engineStatus !== "ready" || !engine) return;
    let cancelled = false;
    const cfg = aiLevel(setup.level);
    const t0 = performance.now();
    void (async () => {
      let uci: string | null = null;
      if (cfg.randomRate > 0 && Math.random() < cfg.randomRate) {
        const legal = game.moves({ verbose: true });
        uci = legal.length ? legal[Math.floor(Math.random() * legal.length)].lan : null;
      } else {
        try {
          uci = (await engine.search({ moves, depth: cfg.depth, movetimeMs: cfg.movetimeMs })).best;
        } catch {
          if (!cancelled) setEngineStatus("error");
          return;
        }
      }
      const wait = cfg.minDelayMs - (performance.now() - t0);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (cancelled || !uci) return;
      commit(setup, [...moves, uci], takebacks);
    })();
    return () => {
      cancelled = true;
      engine.stop();
    };
  }, [commit, engineStatus, engineTurn, game, moves, setup, takebacks]);

  // --- Aksi pemain -----------------------------------------------------------------------------
  const onMove = useCallback(
    ({ from, to, promotion }: BoardMove) => {
      if (!setup || outcome || !isLive || turn !== me) return false;
      try {
        const m = new Chess(game.fen()).move({ from, to, promotion });
        commit(setup, [...moves, m.lan], takebacks);
        return true;
      } catch {
        return false;
      }
    },
    [commit, game, isLive, me, moves, outcome, setup, takebacks, turn],
  );

  const goTo = useCallback(
    (ply: number) => {
      const p = Math.max(0, Math.min(livePly, ply));
      setViewPly(p === livePly ? null : p);
    },
    [livePly],
  );

  useEffect(() => {
    if (!setup) return;
    function onKey(e: KeyboardEvent) {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowLeft") goTo(shownPly - 1);
      if (e.key === "ArrowRight") goTo(shownPly + 1);
      if (e.key === "ArrowUp") goTo(0);
      if (e.key === "ArrowDown") goTo(livePly);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, livePly, setup, shownPly]);

  const takebackTo = setup && !outcome ? takebackLength(moves.length, me) : null;
  function takeback() {
    if (!setup || takebackTo === null) return;
    engineRef.current?.stop();
    const tb = takebacks + 1;
    setTakebacks(tb);
    commit(setup, moves.slice(0, takebackTo), tb);
  }

  function resign() {
    if (!setup || outcome) return;
    const o: GameOutcome = { result: me === "w" ? "0-1" : "1-0", termination: "resign" };
    setManualOutcome(o);
    localStorage.removeItem(STORAGE_KEY);
    void saveGame(setup, moves, takebacks, o);
  }

  function begin(s: Setup, startMoves: string[], tb: number) {
    if (setup?.level !== s.level) setEngineStatus("loading");
    setSetup(s);
    setMoves(startMoves);
    setTakebacks(tb);
    setManualOutcome(null);
    setViewPly(null);
    setFlipped(false);
    setSave({ status: "idle" });
    savingRef.current = false;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...s, moves: startMoves, takebacks: tb } satisfies Saved));
  }

  function backToSetup() {
    setSetup(null);
    setEngineStatus("loading");
  }

  async function copyPgn() {
    if (!setup) return;
    await navigator.clipboard.writeText(makePgn(setup, moves, takebacks, outcome, playerName));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  if (!setup) {
    return (
      <SetupPanel
        resumable={resumable}
        onStart={(lvl, color) => begin({ level: lvl, color }, [], 0)}
        onResume={(s) => begin({ level: s.level, color: s.color }, s.moves, s.takebacks)}
        onDiscard={() => {
          localStorage.removeItem(STORAGE_KEY);
          window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
        }}
      />
    );
  }

  const cfg = aiLevel(setup.level);
  const orientation: Color = flipped ? (setup.color === "white" ? "black" : "white") : setup.color;
  const top = orientation === "white" ? "b" : "w";
  const bottom = top === "w" ? "b" : "w";
  const bar = (color: "w" | "b") => {
    const isMe = color === me;
    return (
      <PlayerBar
        name={isMe ? playerName : "Komputer"}
        subtitle={isMe ? "Anda" : `Level ${cfg.level} · ${cfg.name}`}
        color={color}
        captured={material.captured[color]}
        advantage={color === "w" ? material.diff : -material.diff}
        active={!outcome && turn === color}
        clock={
          !isMe && thinking ? (
            <span className="animate-pulse text-xs text-muted" role="status">
              berpikir…
            </span>
          ) : undefined
        }
      />
    );
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-3 px-2 py-2 sm:px-3 sm:py-4 phone-land:grid-cols-[auto_minmax(0,1fr)] phone-land:py-2 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6 lg:px-4 lg:py-6">
      <section className="mx-auto w-full min-w-0 max-w-[min(100%,calc(100dvh-10rem))] phone-land:w-[calc(100dvh-8rem)] phone-land:max-w-none">
        {bar(top)}
        <div className="relative">
          <ChessBoardView
            fen={shownFen}
            orientation={orientation}
            movableColor={!outcome && isLive && turn === me && engineStatus !== "error" ? me : null}
            lastMove={lastMove}
            onMove={onMove}
            outcome={isLive ? outcome : null}
            celebrate={outcome?.result === (me === "w" ? "1-0" : "0-1")}
          />
          {!isLive && (
            <button
              type="button"
              onClick={() => setViewPly(null)}
              className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-gold px-4 py-1.5 text-sm font-medium text-on-accent shadow-lg"
            >
              Kembali ke posisi terkini
            </button>
          )}
        </div>
        {bar(bottom)}
      </section>

      <aside className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface lg:max-h-[calc(100dvh-7rem)]">
        <div className="border-b border-line px-4 py-3">
          <h1 className="font-semibold">
            Lawan komputer · Level {cfg.level} ({cfg.name})
          </h1>
          <p className="text-xs text-muted">
            {engineStatus === "loading" && "Memuat engine Stockfish…"}
            {engineStatus === "error" && (
              <span className="text-danger">Engine gagal dimuat. Periksa koneksi lalu muat ulang halaman.</span>
            )}
            {engineStatus === "ready" &&
              (outcome ? "Permainan selesai" : thinking ? "Komputer sedang berpikir" : "Giliran Anda")}
            {takebacks > 0 && ` · ${takebacks}× ambil kembali`}
          </p>
        </div>

        {outcome && (
          <div className="border-b border-line bg-gold/10 px-4 py-3">
            <div className="text-xs uppercase tracking-wider text-gold">Permainan selesai · {outcome.result}</div>
            <div className="mt-0.5 font-medium">{describeOutcome(outcome)}</div>
            <div className="mt-1.5 text-xs text-muted">
              {save.status === "saving" && "Menyimpan ke riwayat…"}
              {save.status === "saved" && (
                <Link href={`/history/offline/${save.id}`} className="text-gold hover:underline">
                  ✓ Tersimpan di riwayat — lihat ulang
                </Link>
              )}
              {save.status === "error" && (
                <button
                  type="button"
                  onClick={() => outcome && void saveGame(setup, moves, takebacks, outcome)}
                  className="text-danger hover:underline"
                >
                  Gagal menyimpan. Coba lagi
                </button>
              )}
            </div>
          </div>
        )}

        <div className="border-b border-line lg:hidden">
          <MoveList variant="strip" sans={sans} viewPly={shownPly} onSelectPly={goTo} />
        </div>
        <div className="hidden min-h-40 flex-1 overflow-y-auto py-2 lg:block">
          <MoveList sans={sans} viewPly={shownPly} onSelectPly={goTo} />
        </div>

        <div className="grid grid-cols-4 gap-1 border-t border-line p-2">
          <NavBtn label="Awal" onClick={() => goTo(0)} disabled={shownPly === 0}>⏮</NavBtn>
          <NavBtn label="Sebelumnya" onClick={() => goTo(shownPly - 1)} disabled={shownPly === 0}>◀</NavBtn>
          <NavBtn label="Berikutnya" onClick={() => goTo(shownPly + 1)} disabled={isLive}>▶</NavBtn>
          <NavBtn label="Terkini" onClick={() => goTo(livePly)} disabled={isLive}>⏭</NavBtn>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-line p-3 text-sm">
          <BoardThemePicker className="order-last col-span-2" />
          <ActionBtn onClick={takeback} disabled={takebackTo === null}>
            ↶ Ambil kembali
          </ActionBtn>
          <ActionBtn onClick={() => setFlipped((v) => !v)}>⇅ Balik papan</ActionBtn>
          <ActionBtn onClick={copyPgn} disabled={moves.length === 0}>
            {copied ? "✓ Tersalin" : "⧉ Salin PGN"}
          </ActionBtn>
          <ActionBtn onClick={resign} disabled={Boolean(outcome) || moves.length === 0} danger>
            🏳️ Menyerah
          </ActionBtn>
          {outcome ? (
            <>
              <button
                type="button"
                onClick={() => begin(setup, [], 0)}
                className="rounded-xl bg-gold px-3 py-2.5 font-medium text-on-accent transition hover:bg-gold-strong"
              >
                Main lagi
              </button>
              <button
                type="button"
                onClick={backToSetup}
                className="rounded-xl border border-line bg-surface-2 px-3 py-2.5 transition hover:border-muted"
              >
                Ganti level
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={backToSetup}
              className="col-span-2 rounded-xl border border-line bg-surface-2 px-3 py-2.5 transition hover:border-muted"
            >
              Ganti level / warna
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}

function SetupPanel({
  resumable,
  onStart,
  onResume,
  onDiscard,
}: {
  resumable: Saved | null;
  onStart: (level: number, color: Color) => void;
  onResume: (s: Saved) => void;
  onDiscard: () => void;
}) {
  const [level, setLevel] = useState(3);
  const [color, setColor] = useState<Color | "random">("white");

  function start() {
    onStart(level, color === "random" ? (Math.random() < 0.5 ? "white" : "black") : color);
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8">
      <h1 className="font-display text-3xl font-semibold tracking-tight">Lawan komputer</h1>
      <p className="mt-2 text-sm text-muted">
        Engine Stockfish berjalan langsung di browser Anda. Mode ini satu-satunya yang mengizinkan ambil kembali
        langkah. Game yang selesai tersimpan di Riwayat.
      </p>

      {resumable && (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-gold/60 bg-gold/10 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="font-medium">Permainan belum selesai</div>
            <div className="text-sm text-muted">
              Level {resumable.level} · Anda {resumable.color === "white" ? "Putih" : "Hitam"} · {resumable.moves.length} langkah
            </div>
          </div>
          <button type="button" onClick={onDiscard} className="min-h-11 rounded-lg px-3 text-sm text-muted hover:text-danger">
            Buang
          </button>
          <button
            type="button"
            onClick={() => onResume(resumable)}
            className="min-h-11 rounded-lg bg-gold px-4 text-sm font-medium text-on-accent hover:bg-gold-strong"
          >
            Lanjutkan
          </button>
        </div>
      )}

      <fieldset className="mt-8">
        <legend className="text-sm font-medium">Level</legend>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {AI_LEVELS.map((l) => (
            <button
              key={l.level}
              type="button"
              onClick={() => setLevel(l.level)}
              aria-pressed={level === l.level}
              className={`rounded-xl border px-2 py-3 text-center transition ${
                level === l.level ? "border-gold bg-gold/15 text-gold-strong" : "border-line bg-surface hover:border-muted"
              }`}
            >
              <div className="text-lg font-semibold">{l.level}</div>
              <div className="truncate text-xs text-muted">{l.name}</div>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-6">
        <legend className="text-sm font-medium">Warna Anda</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {(
            [
              ["white", "♔ Putih"],
              ["random", "⚄ Acak"],
              ["black", "♚ Hitam"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setColor(value)}
              aria-pressed={color === value}
              className={`min-h-11 rounded-xl border px-3 py-2.5 transition ${
                color === value ? "border-gold bg-gold/15 text-gold-strong" : "border-line bg-surface hover:border-muted"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      <button
        type="button"
        onClick={start}
        className="mt-8 w-full rounded-xl bg-gold px-4 py-3 font-medium text-on-accent transition hover:bg-gold-strong"
      >
        Mulai
      </button>
      {resumable && (
        <p className="mt-2 text-center text-xs text-muted">Memulai permainan baru akan membuang permainan yang belum selesai.</p>
      )}
      <p className="mt-6 text-xs text-muted">
        Engine: Stockfish 19 (lite, GPL-3.0) via stockfish.js —{" "}
        <a href="/tentang" className="underline hover:text-text">
          lisensi &amp; sumber
        </a>
        .
      </p>
    </div>
  );
}

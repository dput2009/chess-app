"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Chess } from "chess.js";
import { BoardThemePicker } from "./board-theme-picker";
import { ChessBoardView, type BoardMove } from "./chess-board-view";
import { MoveList } from "./move-list";
import { PlayerBar } from "./player-bar";
import { boardOutcome, describeOutcome, type GameOutcome } from "@/lib/chess/status";
import { materialInfo } from "@/lib/chess/material";
import { buildPgn, pgnDate, replayUci as replay } from "@/lib/chess/pgn";
import { createClient } from "@/lib/supabase/client";

type SaveState = { status: "idle" | "saving" | "saved" | "error"; id?: string };

function makePgn(uci: string[], outcome: GameOutcome | null) {
  return buildPgn(uci, {
    Event: "Bidak — satu layar",
    Date: pgnDate(),
    White: "Putih",
    Black: "Hitam",
    Result: outcome?.result ?? "*",
    ...(outcome ? { Termination: outcome.termination } : {}),
  });
}

export function LocalGame() {
  const [moves, setMoves] = useState<string[]>([]);
  const [viewPly, setViewPly] = useState<number | null>(null); // null = posisi terkini
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const [autoFlip, setAutoFlip] = useState(false);
  const [manualOutcome, setManualOutcome] = useState<GameOutcome | null>(null);
  const [copied, setCopied] = useState(false);
  const [save, setSave] = useState<SaveState>({ status: "idle" });
  const savingRef = useRef(false);

  const { game, fens } = useMemo(() => replay(moves), [moves]);
  const history = useMemo(() => game.history({ verbose: true }), [game]);
  const sans = history.map((m) => m.san);
  const outcome = manualOutcome ?? boardOutcome(game);
  const livePly = moves.length;
  const shownPly = viewPly ?? livePly;
  const isLive = shownPly === livePly;
  const shownFen = fens[shownPly];
  const shown = useMemo(() => new Chess(shownFen), [shownFen]);
  const material = materialInfo(shown);
  const lastMove = shownPly > 0 ? { from: history[shownPly - 1].from, to: history[shownPly - 1].to } : null;
  const turn = game.turn();

  // Simpan ke Riwayat sekali, tepat saat permainan selesai (dipanggil dari event, bukan effect).
  const saveGame = useCallback(async (uci: string[], o: GameOutcome) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSave({ status: "saving" });
    const { data, error } = await createClient()
      .from("offline_games")
      .insert({
        mode: "local",
        pgn: makePgn(uci, o),
        result: o.result,
        termination: o.termination,
        ply_count: uci.length,
      })
      .select("id")
      .single();
    if (error) {
      savingRef.current = false; // izinkan coba lagi
      setSave({ status: "error" });
    } else {
      setSave({ status: "saved", id: data.id });
    }
  }, []);

  const onMove = useCallback(
    ({ from, to, promotion }: BoardMove) => {
      if (outcome || !isLive) return false;
      const probe = new Chess(game.fen());
      try {
        const m = probe.move({ from, to, promotion });
        const next = [...moves, m.lan];
        setMoves(next);
        if (autoFlip) setOrientation(m.color === "w" ? "black" : "white");
        const ended = boardOutcome(replay(next).game);
        if (ended) void saveGame(next, ended);
        return true;
      } catch {
        return false;
      }
    },
    [autoFlip, game, isLive, moves, outcome, saveGame],
  );

  const goTo = useCallback(
    (ply: number) => {
      const p = Math.max(0, Math.min(livePly, ply));
      setViewPly(p === livePly ? null : p);
    },
    [livePly],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowLeft") goTo(shownPly - 1);
      if (e.key === "ArrowRight") goTo(shownPly + 1);
      if (e.key === "ArrowUp") goTo(0);
      if (e.key === "ArrowDown") goTo(livePly);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, livePly, shownPly]);

  function newGame() {
    setMoves([]);
    setManualOutcome(null);
    setViewPly(null);
    setOrientation("white");
    setSave({ status: "idle" });
    savingRef.current = false;
  }

  function finishManually(o: GameOutcome) {
    setManualOutcome(o);
    void saveGame(moves, o);
  }

  async function copyPgn() {
    await navigator.clipboard.writeText(makePgn(moves, outcome));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const top = orientation === "white" ? "b" : "w";
  const bottom = top === "w" ? "b" : "w";
  const bar = (color: "w" | "b") => (
    <PlayerBar
      name={color === "w" ? "Putih" : "Hitam"}
      color={color}
      captured={material.captured[color]}
      advantage={color === "w" ? material.diff : -material.diff}
      active={!outcome && turn === color}
    />
  );

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-3 px-2 py-2 sm:px-3 sm:py-4 phone-land:grid-cols-[auto_minmax(0,1fr)] phone-land:py-2 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6 lg:px-4 lg:py-6">
      {/* Kolom papan */}
      <section className="mx-auto w-full min-w-0 max-w-[min(100%,calc(100dvh-10rem))] phone-land:w-[calc(100dvh-8rem)] phone-land:max-w-none">
        {bar(top)}
        <div className="relative">
          <ChessBoardView
            fen={shownFen}
            orientation={orientation}
            movableColor={!outcome && isLive ? "both" : null}
            lastMove={lastMove}
            onMove={onMove}
          />
          {!isLive && (
            <button
              type="button"
              onClick={() => setViewPly(null)}
              className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-gold px-4 py-1.5 text-sm font-medium text-ink shadow-lg"
            >
              Kembali ke posisi terkini
            </button>
          )}
        </div>
        {bar(bottom)}
      </section>

      {/* Panel kanan */}
      <aside className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface lg:max-h-[calc(100dvh-7rem)]">
        <div className="border-b border-line px-4 py-3">
          <h1 className="font-semibold">Satu layar</h1>
          <p className="text-xs text-muted">Dua pemain bergantian di perangkat ini</p>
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
                <button type="button" onClick={() => outcome && void saveGame(moves, outcome)} className="text-danger hover:underline">
                  Gagal menyimpan. Coba lagi
                </button>
              )}
            </div>
          </div>
        )}

        {/* HP: strip horizontal ringkas; desktop: daftar vertikal */}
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
          <ActionBtn onClick={() => setOrientation((o) => (o === "white" ? "black" : "white"))}>⇅ Balik papan</ActionBtn>
          <ActionBtn onClick={() => setAutoFlip((v) => !v)} pressed={autoFlip}>
            ⟳ Putar otomatis
          </ActionBtn>
          <ActionBtn onClick={copyPgn} disabled={moves.length === 0} wide>
            {copied ? "✓ Tersalin" : "⧉ Salin PGN"}
          </ActionBtn>
          <ActionBtn
            onClick={() => finishManually({ result: "1/2-1/2", termination: "agreement" })}
            disabled={Boolean(outcome) || moves.length < 2}
          >
            ½ Sepakat remis
          </ActionBtn>
          <ActionBtn
            onClick={() => finishManually({ result: turn === "w" ? "0-1" : "1-0", termination: "resign" })}
            disabled={Boolean(outcome)}
            danger
          >
            ⚑ {turn === "w" ? "Putih" : "Hitam"} menyerah
          </ActionBtn>
          <button
            type="button"
            onClick={newGame}
            className="col-span-2 rounded-xl bg-gold px-3 py-2.5 font-medium text-ink transition hover:bg-gold-strong"
          >
            Permainan baru
          </button>
        </div>
      </aside>
    </div>
  );
}

function NavBtn({ children, label, onClick, disabled }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="rounded-lg py-3 text-lg text-muted transition hover:bg-surface-2 hover:text-text disabled:opacity-30 lg:py-2 lg:text-base"
    >
      {children}
    </button>
  );
}

function ActionBtn({
  children,
  onClick,
  disabled,
  pressed,
  danger,
  wide,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  danger?: boolean;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      className={`rounded-xl border px-3 py-3 text-left transition lg:py-2 disabled:opacity-40 ${wide ? "col-span-2" : ""} ${
        pressed ? "border-gold/60 bg-gold/10 text-gold-strong" : "border-line bg-surface-2 hover:border-muted"
      } ${danger ? "hover:border-danger/60 hover:text-danger" : ""}`}
    >
      {children}
    </button>
  );
}

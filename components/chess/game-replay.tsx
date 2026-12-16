"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Chess } from "chess.js";
import { AnalysisPanel, type AnalysisInfo } from "./analysis-panel";
import { BoardThemePicker } from "./board-theme-picker";
import { ChessBoardView } from "./chess-board-view";
import { MoveList } from "./move-list";
import { PlayerBar } from "./player-bar";
import { formatEval, reviewGame, unpackEvals, type Eval } from "@/lib/analysis/accuracy";
import { replayPgn } from "@/lib/chess/pgn";
import { materialInfo } from "@/lib/chess/material";
import { describeOutcome, type GameResult, type Termination } from "@/lib/chess/status";

interface Props {
  title: string;
  subtitle: string;
  pgn: string;
  whiteName: string;
  blackName: string;
  result: GameResult | "*";
  termination: Termination | null;
  orientation: "white" | "black";
  /** Daftar riwayat asal game ini. */
  backHref: string;
  /** null = game belum selesai atau saya tidak berhak melihat analisisnya. */
  analysis: AnalysisInfo | null;
}

/** Pemutar ulang game tersimpan: papan read-only + navigasi langkah. */
export function GameReplay(props: Props) {
  const parsed = useMemo(() => {
    try {
      return replayPgn(props.pgn);
    } catch {
      return null;
    }
  }, [props.pgn]);

  const total = parsed ? parsed.history.length : 0;
  const [ply, setPly] = useState(total);
  const [orientation, setOrientation] = useState(props.orientation);
  const [copied, setCopied] = useState(false);
  const [evals, setEvals] = useState<Eval[] | null>(() => (props.analysis?.saved ? unpackEvals(props.analysis.saved) : null));

  const uci = useMemo(() => parsed?.history.map((m) => m.lan) ?? [], [parsed]);
  const sans = useMemo(() => parsed?.history.map((m) => m.san) ?? [], [parsed]);
  const review = useMemo(() => (evals && evals.length === uci.length + 1 ? reviewGame(evals, uci) : null), [evals, uci]);
  const marks = useMemo(() => review?.moves.map((m) => m.cls), [review]);

  const goTo = useCallback((p: number) => setPly(Math.max(0, Math.min(total, p))), [total]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowLeft") goTo(ply - 1);
      if (e.key === "ArrowRight") goTo(ply + 1);
      if (e.key === "ArrowUp") goTo(0);
      if (e.key === "ArrowDown") goTo(total);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, ply, total]);

  if (!parsed) {
    return <p className="p-10 text-center text-danger">PGN game ini rusak dan tidak bisa diputar ulang.</p>;
  }

  const fen = parsed.fens[ply];
  const material = materialInfo(new Chess(fen));
  const last = ply > 0 ? parsed.history[ply - 1] : null;
  const reviewed = review && ply > 0 ? review.moves[ply - 1] : null;
  const better = reviewed && reviewed.cls !== "best" ? (evals?.[ply - 1].best ?? null) : null;
  const betterMove = better ? { from: better.slice(0, 2), to: better.slice(2, 4), promotion: better[4] } : null;
  const betterSan = betterMove ? new Chess(parsed.fens[ply - 1]).move(betterMove).san : null;
  // Panah hanya untuk langkah yang keliru, supaya papan tidak ramai
  const arrow = betterMove && reviewed?.cls !== "good" ? { from: betterMove.from, to: betterMove.to } : null;
  const top = orientation === "white" ? "b" : "w";
  const bottom = top === "w" ? "b" : "w";
  const bar = (c: "w" | "b") => (
    <PlayerBar
      name={c === "w" ? props.whiteName : props.blackName}
      color={c}
      captured={material.captured[c]}
      advantage={c === "w" ? material.diff : -material.diff}
      active={false}
    />
  );

  async function copyPgn() {
    await navigator.clipboard.writeText(props.pgn);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-3 px-2 py-2 sm:px-3 sm:py-4 phone-land:grid-cols-[auto_minmax(0,1fr)] phone-land:py-2 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6 lg:px-4 lg:py-6">
      <section className="mx-auto w-full min-w-0 max-w-[min(100%,calc(100dvh-10rem))] phone-land:w-[calc(100dvh-8rem)] phone-land:max-w-none">
        {bar(top)}
        {review && evals && (
          <div className="mb-1.5 flex items-center gap-2" role="img" aria-label={`Evaluasi ${formatEval(evals[ply])}, peluang menang Putih ${Math.round(review.wins[ply])}%`}>
            <div className="h-2 flex-1 overflow-hidden rounded-full border border-line bg-ink">
              <div className="h-full bg-text transition-[width] duration-200" style={{ width: `${review.wins[ply]}%` }} />
            </div>
            <span className="tabular w-11 text-right text-xs font-semibold">{formatEval(evals[ply])}</span>
          </div>
        )}
        <ChessBoardView
          fen={fen}
          orientation={orientation}
          movableColor={null}
          lastMove={last ? { from: last.from, to: last.to } : null}
          arrow={arrow}
          onMove={() => false}
          outcome={
            ply === total && props.result !== "*" && props.termination
              ? { result: props.result, termination: props.termination }
              : null
          }
        />
        {bar(bottom)}
      </section>

      <aside className="flex min-h-0 min-w-0 flex-col overflow-x-hidden overflow-y-auto rounded-2xl border border-line bg-surface lg:max-h-[calc(100dvh-7rem)]">
        {/* HP: langkah, navigasi, dan analisis tepat di bawah papan; judul & hasil menyusul */}
        <div className="max-lg:order-3 border-b border-line px-4 py-3">
          <Link href={props.backHref} className="text-xs text-muted hover:text-text">
            ← Riwayat
          </Link>
          <h1 className="mt-1 font-semibold">{props.title}</h1>
          <p className="text-xs text-muted">{props.subtitle}</p>
        </div>
        <div className="max-lg:order-3 border-b border-line bg-gold/10 px-4 py-3">
          <div className="text-xs uppercase tracking-wider text-gold">Hasil · {props.result}</div>
          <div className="mt-0.5 font-medium">
            {props.result !== "*" && props.termination
              ? describeOutcome({ result: props.result, termination: props.termination })
              : "Tidak selesai"}
          </div>
        </div>
        {props.analysis && (
          <div className="max-lg:order-2">
            <AnalysisPanel
              info={props.analysis}
              uci={uci}
              sans={sans}
              evals={evals}
              review={review}
              onEvals={setEvals}
              bestSan={betterSan}
              whiteName={props.whiteName}
              blackName={props.blackName}
              ply={ply}
              onSelectPly={goTo}
            />
          </div>
        )}
        {/* HP: strip horizontal ringkas; desktop: daftar vertikal */}
        <div className="order-1 border-b border-line lg:hidden">
          <MoveList variant="strip" sans={sans} marks={marks} viewPly={ply} onSelectPly={goTo} />
        </div>
        <div className="hidden min-h-40 flex-1 overflow-y-auto py-2 lg:block">
          <MoveList sans={sans} marks={marks} viewPly={ply} onSelectPly={goTo} />
        </div>
        <div className="grid grid-cols-4 gap-1 border-line p-2 max-lg:order-1 max-lg:border-b lg:sticky lg:bottom-0 lg:z-10 lg:border-t lg:bg-surface">
          {[
            ["Awal", "⏮", 0, ply === 0],
            ["Sebelumnya", "◀", ply - 1, ply === 0],
            ["Berikutnya", "▶", ply + 1, ply === total],
            ["Akhir", "⏭", total, ply === total],
          ].map(([label, icon, target, disabled]) => (
            <button
              key={label as string}
              type="button"
              aria-label={label as string}
              title={label as string}
              onClick={() => goTo(target as number)}
              disabled={disabled as boolean}
              className="rounded-lg py-3 text-lg text-muted transition hover:bg-surface-2 hover:text-text disabled:opacity-30 lg:py-2 lg:text-base"
            >
              {icon}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 border-line p-3 text-sm max-lg:order-4 lg:border-t">
          <BoardThemePicker className="order-last col-span-2" />
          <button
            type="button"
            onClick={() => setOrientation((o) => (o === "white" ? "black" : "white"))}
            className="rounded-xl border border-line bg-surface-2 px-3 py-3 text-left lg:py-2 transition hover:border-muted"
          >
            ⇅ Balik papan
          </button>
          <button
            type="button"
            onClick={copyPgn}
            className="rounded-xl border border-line bg-surface-2 px-3 py-3 text-left lg:py-2 transition hover:border-muted"
          >
            {copied ? "✓ Tersalin" : "⧉ Salin PGN"}
          </button>
        </div>
      </aside>
    </div>
  );
}

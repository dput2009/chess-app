"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { Chess, type Square } from "chess.js";
import { Chessboard } from "react-chessboard";
import { PromotionDialog, type PromotionPiece } from "./promotion-dialog";
import { Confetti, EndBadges } from "./end-badges";
import type { GameOutcome } from "@/lib/chess/status";

export interface BoardMove {
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

interface Props {
  fen: string;
  orientation: "white" | "black";
  /** Warna yang boleh digerakkan pengguna saat ini; null = papan terkunci. */
  movableColor: "w" | "b" | "both" | null;
  lastMove?: { from: string; to: string } | null;
  /** Panah saran (mis. langkah terbaik menurut analisis). */
  arrow?: { from: string; to: string } | null;
  /** Kembalikan true bila langkah diterima. */
  onMove: (move: BoardMove) => boolean;
  /** Hasil akhir: penanda di kedua raja. Isi hanya saat papan menampilkan posisi akhir. */
  outcome?: GameOutcome | null;
  /** Konfeti saat hasil muncul selagi halaman terbuka (pengguna ini menang). Tidak saat membuka game yang sudah selesai. */
  celebrate?: boolean;
}

const LAST_MOVE_BG = "rgba(224, 168, 79, 0.38)";
const SELECTED_BG = "rgba(224, 168, 79, 0.62)";
const DOT = "radial-gradient(circle, rgba(15,17,21,.32) 22%, transparent 24%)";
const RING = "radial-gradient(circle, transparent 58%, rgba(15,17,21,.32) 60%)";
const ARROW = "#6cc08b";
const CHECK = "radial-gradient(circle, rgba(229,96,77,.95) 0%, rgba(229,96,77,.55) 35%, transparent 72%)";
const WINNER = "radial-gradient(circle, rgba(240,189,98,.95) 0%, rgba(240,189,98,.5) 40%, transparent 74%)";

export function ChessBoardView({ fen, orientation, movableColor, lastMove, arrow, onMove, outcome = null, celebrate = false }: Props) {
  const [selected, setSelected] = useState<Square | null>(null);
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null);
  // Reset pilihan saat posisi berubah (pola "adjust state on prop change" React).
  const [prevFen, setPrevFen] = useState(fen);
  if (prevFen !== fen) {
    setPrevFen(fen);
    setSelected(null);
    setPending(null);
  }

  const position = useMemo(() => new Chess(fen), [fen]);
  const turn = position.turn();

  const winner = outcome && outcome.result !== "1/2-1/2" ? (outcome.result === "1-0" ? "w" : "b") : null;
  const kings = useMemo(
    () => ({ w: position.findPiece({ type: "k", color: "w" })[0], b: position.findPiece({ type: "k", color: "b" })[0] }),
    [position],
  );

  // Konfeti hanya bila hasil berubah dari "belum ada" ke "ada" selama komponen terbuka,
  // dan sekali per posisi akhir (maju-mundur riwayat tidak memicu ulang).
  const hasOutcome = outcome !== null;
  const [prevHasOutcome, setPrevHasOutcome] = useState(hasOutcome);
  const [burst, setBurst] = useState<{ id: number; fen: string } | null>(null);
  if (prevHasOutcome !== hasOutcome) {
    setPrevHasOutcome(hasOutcome);
    if (hasOutcome && celebrate && winner && burst?.fen !== fen) setBurst({ id: (burst?.id ?? 0) + 1, fen });
  }
  const winnerKing = winner ? kings[winner] : undefined;
  const canMove = movableColor === "both" || movableColor === turn;

  const targets = useMemo(() => {
    if (!selected) return [];
    return position.moves({ square: selected, verbose: true });
  }, [position, selected]);

  function needsPromotion(from: string, to: string) {
    return position
      .moves({ square: from as Square, verbose: true })
      .some((m) => m.to === to && m.promotion);
  }

  function isLegal(from: string, to: string) {
    return position.moves({ square: from as Square, verbose: true }).some((m) => m.to === to);
  }

  function tryMove(from: string, to: string): boolean {
    if (!canMove || !isLegal(from, to)) return false;
    if (needsPromotion(from, to)) {
      setPending({ from, to });
      return false; // bidak kembali sampai pilihan promosi dibuat
    }
    const ok = onMove({ from, to });
    if (ok) setSelected(null);
    return ok;
  }

  function onSquareClick(square: string) {
    if (!canMove) return;
    if (selected && targets.some((m) => m.to === square)) {
      tryMove(selected, square);
      return;
    }
    const piece = position.get(square as Square);
    if (piece && piece.color === turn && square !== selected) setSelected(square as Square);
    else setSelected(null);
  }

  const squareStyles = useMemo(() => {
    const s: Record<string, CSSProperties> = {};
    if (lastMove) {
      s[lastMove.from] = { background: LAST_MOVE_BG };
      s[lastMove.to] = { background: LAST_MOVE_BG };
    }
    if (position.inCheck()) {
      const [king] = position.findPiece({ type: "k", color: turn });
      if (king) s[king] = { ...s[king], backgroundImage: CHECK };
    }
    if (winnerKing) s[winnerKing] = { ...s[winnerKing], backgroundImage: WINNER };
    if (selected) s[selected] = { background: SELECTED_BG };
    for (const m of targets) {
      s[m.to] = { ...s[m.to], backgroundImage: m.captured ? RING : DOT };
    }
    return s;
  }, [lastMove, position, selected, targets, turn, winnerKing]);

  const arrowFrom = arrow?.from;
  const arrowTo = arrow?.to;
  const arrows = useMemo(
    () => (arrowFrom && arrowTo ? [{ startSquare: arrowFrom, endSquare: arrowTo, color: ARROW }] : []),
    [arrowFrom, arrowTo],
  );

  return (
    <div data-chess-board className="relative w-full select-none touch-none [container-type:inline-size]">
      <Chessboard
        options={{
          id: "bidak-board",
          position: fen,
          boardOrientation: orientation,
          squareStyles,
          lightSquareStyle: { backgroundColor: "var(--sq-light)" },
          darkSquareStyle: { backgroundColor: "var(--sq-dark)" },
          lightSquareNotationStyle: { color: "var(--sq-dark)", fontWeight: 600 },
          darkSquareNotationStyle: { color: "var(--sq-light)", fontWeight: 600 },
          boardStyle: { borderRadius: "6px", overflow: "hidden", boxShadow: "0 20px 50px rgba(0,0,0,.45)" },
          dropSquareStyle: { boxShadow: "inset 0 0 0 4px rgba(224,168,79,.8)" },
          animationDurationInMs: 160,
          allowDrawingArrows: true,
          arrows,
          canDragPiece: ({ piece }) => canMove && piece.pieceType[0] === turn,
          onPieceDrag: ({ square }) => square && setSelected(square as Square),
          onPieceDrop: ({ sourceSquare, targetSquare }) =>
            targetSquare ? tryMove(sourceSquare, targetSquare) : false,
          onSquareClick: ({ square }) => onSquareClick(square),
        }}
      />
      {outcome && <EndBadges outcome={outcome} kings={kings} orientation={orientation} />}
      {burst && winnerKing && burst.fen === fen && (
        <Confetti key={burst.id} square={winnerKing} orientation={orientation} />
      )}
      {pending && (
        <PromotionDialog
          color={turn}
          onSelect={(piece) => {
            const ok = onMove({ ...pending, promotion: piece });
            setPending(null);
            if (ok) setSelected(null);
          }}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  );
}

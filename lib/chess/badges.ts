import type { GameOutcome } from "./status";

export type BadgeKind = "win" | "mate" | "resign" | "timeout" | "lose" | "draw";
type Color = "w" | "b";
type Kind = BadgeKind;

/** Penanda tiap raja menurut hasil: pemenang mahkota; yang kalah #, bendera putih, atau jam; remis ½ di keduanya. */
export function badgeKinds(o: GameOutcome): Record<Color, Kind> {
  if (o.result === "1/2-1/2") return { w: "draw", b: "draw" };
  const winner: Color = o.result === "1-0" ? "w" : "b";
  const loser: Color = winner === "w" ? "b" : "w";
  const lose: Kind =
    o.termination === "checkmate"
      ? "mate"
      : o.termination === "resign" || o.termination === "abandoned"
        ? "resign"
        : o.termination === "timeout"
          ? "timeout"
          : "lose";
  return { [winner]: "win", [loser]: lose } as Record<Color, Kind>;
}

/** Posisi kotak (0..7 kolom/baris dari kiri-atas layar) sesuai arah papan. */
export function squareCell(square: string, orientation: "white" | "black") {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  return orientation === "white" ? { col: file, row: 7 - rank } : { col: 7 - file, row: rank };
}

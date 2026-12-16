import type { CSSProperties, ReactNode } from "react";
import type { GameOutcome } from "@/lib/chess/status";
import { badgeKinds, squareCell, type BadgeKind as Kind } from "@/lib/chess/badges";

type Color = "w" | "b";

// Warna tetap (tidak ikut tema terang/gelap) karena menempel di papan.
const BG: Record<Kind, string> = {
  win: "#3a9d5d",
  mate: "#d64a3a",
  resign: "#d64a3a",
  timeout: "#d64a3a",
  lose: "#d64a3a",
  draw: "#7a8392",
};

const LABEL: Record<Kind, string> = {
  win: "menang",
  mate: "kena skakmat",
  resign: "menyerah",
  timeout: "waktu habis",
  lose: "kalah",
  draw: "remis",
};

function Icon({ kind }: { kind: Kind }): ReactNode {
  const common = { width: "62%", height: "62%", viewBox: "0 0 24 24", fill: "#fff", "aria-hidden": true } as const;
  switch (kind) {
    case "win":
      return (
        <svg {...common}>
          <path d="M3 8.5 7.5 12 12 5l4.5 7L21 8.5 19 18H5L3 8.5Z" />
          <rect x="5" y="19.2" width="14" height="2.3" rx="1" />
        </svg>
      );
    case "resign":
      return (
        <svg {...common}>
          <rect x="4.5" y="3" width="2.2" height="19" rx="1" />
          <path d="M7.5 4h11.5l-2.6 4.2L19 12.5H7.5Z" />
        </svg>
      );
    case "timeout":
      return (
        <svg {...common} fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round">
          <circle cx="12" cy="13" r="8" />
          <path d="M12 9v4.5l3 2M9.5 2.5h5" />
        </svg>
      );
    case "draw":
      return <span style={{ fontSize: "1.05em", lineHeight: 1 }}>½</span>;
    case "mate":
      return <span style={{ fontSize: "1.05em", lineHeight: 1 }}>#</span>;
    default:
      return <span style={{ fontSize: "1em", lineHeight: 1 }}>✕</span>;
  }
}

interface BadgeProps {
  kind: Kind;
  col: number;
  row: number;
  side: Color;
}

function Badge({ kind, col, row, side }: BadgeProps) {
  const style: CSSProperties = {
    left: `${(col + 1) * 12.5}%`,
    top: `${row * 12.5}%`,
    background: BG[kind],
  };
  return (
    <div
      role="img"
      aria-label={`Raja ${side === "w" ? "putih" : "hitam"}: ${LABEL[kind]}`}
      className="bidak-badge pointer-events-none absolute z-20 grid aspect-square w-[6%] -translate-x-3/4 -translate-y-1/4 place-items-center rounded-full text-[3.6cqw] font-bold text-white"
      style={style}
    >
      <Icon kind={kind} />
    </div>
  );
}

interface Props {
  outcome: GameOutcome;
  kings: Record<Color, string | undefined>;
  orientation: "white" | "black";
}

export function EndBadges({ outcome, kings, orientation }: Props) {
  const kinds = badgeKinds(outcome);
  return (
    <>
      {(["w", "b"] as const).map((c) => {
        const sq = kings[c];
        if (!sq) return null;
        const { col, row } = squareCell(sq, orientation);
        return <Badge key={c} kind={kinds[c]} col={col} row={row} side={c} />;
      })}
    </>
  );
}

const CONFETTI_COLORS = ["#f0bd62", "#6cc08b", "#e5604d", "#8ca2ad", "#ffffff", "#e0a84f"];

/** Ledakan konfeti dari kotak raja pemenang. Murni CSS; tidak tampil bila pengguna memilih kurangi gerakan. */
export function Confetti({ square, orientation }: { square: string; orientation: "white" | "black" }) {
  const { col, row } = squareCell(square, orientation);
  const cx = (col + 0.5) * 12.5;
  const cy = (row + 0.5) * 12.5;
  return (
    <div aria-hidden className="bidak-confetti pointer-events-none absolute inset-0 z-30 overflow-visible">
      {Array.from({ length: 64 }, (_, i) => {
        // Sebaran deterministik (tanpa Math.random) supaya render tetap murni.
        const angle = (i / 64) * Math.PI * 2 + ((i * 7) % 5) * 0.13;
        const dist = 18 + ((i * 37) % 23);
        const style = {
          left: `${cx}%`,
          top: `${cy}%`,
          background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          "--dx": `${Math.cos(angle) * dist}cqw`,
          "--dy": `${Math.sin(angle) * dist - 10}cqw`,
          "--fall": `${22 + ((i * 13) % 18)}cqw`,
          "--rot": `${((i * 97) % 720) - 360}deg`,
          animationDelay: `${(i % 6) * 25}ms`,
          width: i % 3 === 0 ? "2.2%" : "1.4%",
          height: i % 3 === 0 ? "1.1%" : "2.4%",
        } as CSSProperties;
        return <span key={i} className="bidak-confetti-bit absolute rounded-[1px]" style={style} />;
      })}
    </div>
  );
}

/* eslint-disable @next/next/no-img-element -- foto profil Google, ukuran kecil */
import type { PlayerInfo } from "@/lib/online";
import type { FixtureRow } from "@/lib/league/types";

const FINISHED = new Set(["done", "forfeit", "annulled"]);
export const isFinished = (f: FixtureRow) => FINISHED.has(f.status);

/** Ronde yang sedang berjalan: ronde pertama yang belum selesai semua (atau ronde terakhir). */
export function currentRound(fixtures: FixtureRow[]): number | null {
  if (fixtures.length === 0) return null;
  const pending = fixtures.filter((f) => !isFinished(f)).map((f) => f.round);
  return pending.length ? Math.min(...pending) : Math.max(...fixtures.map((f) => f.round));
}

/** Skor satu sisi dari hasil fixture ("1", "½", "0"), atau null bila belum ada hasil. */
export function sideScore(f: FixtureRow, side: "w" | "b"): string | null {
  if (!f.result || f.status === "annulled") return null;
  if (f.result === "1/2-1/2") return "½";
  if (f.result === "0-0") return "0";
  return (f.result === "1-0") === (side === "w") ? "1" : "0";
}

/** Riwayat hasil seorang pemain, urut ronde (W/D/L). */
export function formOf(playerId: string, fixtures: FixtureRow[]): ("W" | "D" | "L")[] {
  return fixtures
    .filter((f) => (f.white_id === playerId || f.black_id === playerId) && f.result && f.status !== "annulled")
    .sort((a, b) => a.round - b.round)
    .map((f) => {
      const s = sideScore(f, f.white_id === playerId ? "w" : "b");
      return s === "1" ? "W" : s === "½" ? "D" : "L";
    });
}

const TONES = ["bg-[#3b4a6b]", "bg-[#5a3f5e]", "bg-[#3f5e52]", "bg-[#6b4f3b]", "bg-[#4a3f6b]", "bg-[#3b5c6b]"];

export function Avatar({ player, size = "md" }: { player: PlayerInfo | undefined; size?: "sm" | "md" | "lg" }) {
  const cls = size === "lg" ? "size-14 text-lg" : size === "sm" ? "size-6 text-[10px]" : "size-8 text-xs";
  const name = player?.display_name ?? "?";
  if (player?.avatar_url) {
    return <img src={player.avatar_url} alt="" referrerPolicy="no-referrer" className={`${cls} shrink-0 rounded-full border border-line object-cover`} />;
  }
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  const tone = TONES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];
  return (
    <span aria-hidden className={`${cls} ${tone} grid shrink-0 place-items-center rounded-full border border-white/10 font-semibold text-white`}>
      {initials}
    </span>
  );
}

export function FormDots({ form }: { form: ("W" | "D" | "L")[] }) {
  const last = form.slice(-5);
  if (last.length === 0) return <span className="text-xs text-muted/60">—</span>;
  return (
    <span className="flex gap-1" aria-label={`Hasil terakhir: ${last.join(" ")}`}>
      {last.map((r, i) => (
        <span
          key={i}
          title={r === "W" ? "Menang" : r === "D" ? "Remis" : "Kalah"}
          className={`grid size-4 place-items-center rounded-[4px] text-[9px] font-bold ${
            r === "W" ? "bg-ok/25 text-ok" : r === "D" ? "bg-muted/25 text-muted" : "bg-danger/25 text-danger"
          }`}
        >
          {r === "W" ? "M" : r === "D" ? "S" : "K"}
        </span>
      ))}
    </span>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { key: T; label: string; hint?: string }[] }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1">
      {items.map((it) => (
        <button
          key={it.key}
          role="tab"
          type="button"
          aria-selected={value === it.key}
          onClick={() => onChange(it.key)}
          className={`flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            value === it.key ? "bg-surface-2 text-text shadow-inner shadow-black/20" : "text-muted hover:text-text"
          }`}
        >
          {it.label}
          {it.hint && <span className={`rounded-full px-1.5 text-[11px] ${value === it.key ? "bg-gold/20 text-gold" : "bg-surface-2 text-muted"}`}>{it.hint}</span>}
        </button>
      ))}
    </div>
  );
}

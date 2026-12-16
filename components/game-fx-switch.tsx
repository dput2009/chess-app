"use client";

import { GAME_FX, setFx, useFxOn, type GameFxId } from "@/lib/game-fx";

/** Tombol nyala/mati suara game dan label teksnya. Tersimpan di perangkat ini. */
export function GameFxSwitch() {
  return GAME_FX.map((f) => <Toggle key={f.id} id={f.id} label={f.label} />);
}

function Toggle({ id, label }: { id: GameFxId; label: string }) {
  const on = useFxOn(id);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => setFx(id, !on)}
      className="flex w-full items-center gap-2 rounded-lg px-3 py-3 text-left text-sm transition hover:bg-surface-2 sm:py-2"
    >
      <span className="flex-1">{label}</span>
      <span className="text-xs text-muted">{on ? "Nyala" : "Mati"}</span>
      <span
        aria-hidden
        className={`flex h-5 w-9 items-center rounded-full p-0.5 ring-1 ring-line transition ${on ? "justify-end bg-gold" : "justify-start bg-surface-2"}`}
      >
        <span className={`size-4 rounded-full ${on ? "bg-on-accent" : "bg-muted"}`} />
      </span>
    </button>
  );
}

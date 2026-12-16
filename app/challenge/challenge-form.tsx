"use client";

import { useActionState, useState } from "react";
import { createChallengeAction, type ActionState } from "./actions";
import {
  DEFAULT_TIME_KEY,
  MAX_INCREMENT,
  MAX_MINUTES,
  TIME_GROUPS,
  checkTimeControl,
  timeCategory,
} from "@/lib/time-control";

const COLORS = [
  { key: "random", label: "Acak", icon: "◐" },
  { key: "white", label: "Putih", icon: "♔" },
  { key: "black", label: "Hitam", icon: "♚" },
] as const;

export function ChallengeForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(createChallengeAction, { error: null });

  // Terkontrol: pilihan tidak hilang saat form di-reset React setelah server menolak
  const [tc, setTc] = useState<string>(DEFAULT_TIME_KEY);
  const [minutes, setMinutes] = useState("20");
  const [increment, setIncrement] = useState("5");
  const custom = tc === "custom";
  const customCheck = checkTimeControl(Number(minutes || NaN), Number(increment || NaN));
  const customError = custom && "error" in customCheck ? customCheck.error : null;

  return (
    <form action={action} className="space-y-8">
      <fieldset>
        <legend className="mb-3 text-sm font-medium text-muted">Kontrol waktu (menit per pemain + detik tambahan per langkah)</legend>
        <div className="space-y-4">
          {TIME_GROUPS.map((g) => (
            <div key={g.name}>
              <div className="mb-1.5 text-sm">
                <span className="font-medium">{g.name}</span> <span className="text-xs text-muted">{g.hint}</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {g.keys.map((key) => (
                  <label key={key} className="relative cursor-pointer">
                    <input
                      type="radio"
                      name="tc"
                      value={key}
                      checked={tc === key}
                      onChange={() => setTc(key)}
                      aria-label={`${g.name} ${key}`}
                      className="peer sr-only"
                    />
                    <div className="tabular rounded-xl border border-line bg-surface-2 px-1 py-3 text-center font-semibold transition peer-checked:border-gold peer-checked:bg-gold/10 peer-checked:text-gold peer-focus-visible:ring-2 peer-focus-visible:ring-gold hover:border-muted">
                      {key}
                    </div>
                  </label>
                ))}
              </div>
            </div>
          ))}

          <div className={`rounded-xl border transition ${custom ? "border-gold bg-gold/10" : "border-line bg-surface-2"}`}>
            <label className="relative flex cursor-pointer items-center gap-2 px-4 py-3">
              <input type="radio" name="tc" value="custom" checked={custom} onChange={() => setTc("custom")} className="accent-gold" />
              <span className="font-medium">Kustom</span>
              {custom && !customError && (
                <span className="tabular ml-auto text-sm text-muted">
                  {Number(minutes)}+{Number(increment)} · {timeCategory(Number(minutes), Number(increment))}
                </span>
              )}
            </label>
            {custom && (
              <div className="px-4 pb-4">
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs text-muted">
                    Menit per pemain (1–{MAX_MINUTES})
                    <input
                      type="number"
                      name="minutes"
                      inputMode="numeric"
                      min={1}
                      max={MAX_MINUTES}
                      value={minutes}
                      onChange={(e) => setMinutes(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-base text-text"
                    />
                  </label>
                  <label className="text-xs text-muted">
                    Tambahan detik (0–{MAX_INCREMENT})
                    <input
                      type="number"
                      name="increment"
                      inputMode="numeric"
                      min={0}
                      max={MAX_INCREMENT}
                      value={increment}
                      onChange={(e) => setIncrement(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-base text-text"
                    />
                  </label>
                </div>
                {customError && <p className="mt-2 text-xs text-danger">{customError}</p>}
              </div>
            )}
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-sm font-medium text-muted">Saya bermain sebagai</legend>
        <div className="grid grid-cols-3 gap-3">
          {COLORS.map((c, i) => (
            <label key={c.key} className="cursor-pointer">
              <input type="radio" name="color" value={c.key} defaultChecked={i === 0} className="peer sr-only" />
              <div className="flex items-center justify-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-3 transition peer-checked:border-gold peer-checked:bg-gold/10 peer-focus-visible:ring-2 peer-focus-visible:ring-gold hover:border-muted">
                <span className="text-xl">{c.icon}</span>
                <span className="font-medium">{c.label}</span>
              </div>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3">
        <input type="checkbox" name="comments" defaultChecked className="mt-1 size-4 accent-gold" />
        <span>
          <span className="font-medium">Izinkan komentar live</span>
          <span className="block text-xs text-muted">
            Penonton dan pemain bisa berkomentar selama game. Bisa diubah kapan saja dari halaman game.
          </span>
        </span>
      </label>

      {state.error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending || customError !== null}
        className="w-full rounded-xl bg-gold px-4 py-3.5 font-semibold text-on-accent transition hover:bg-gold-strong disabled:opacity-60"
      >
        {pending ? "Membuat tantangan…" : "Buat tautan tantangan"}
      </button>
      <p className="text-center text-xs text-muted">
        Tautan berlaku <b>1 jam</b> untuk 1 game. Teman yang belum punya akun otomatis terdaftar saat masuk lewat
        tautan ini. Game online tidak memiliki undo.
      </p>
    </form>
  );
}

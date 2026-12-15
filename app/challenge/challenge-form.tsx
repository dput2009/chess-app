"use client";

import { useActionState } from "react";
import { createChallengeAction, type ActionState } from "./actions";
import { TIME_CONTROLS } from "@/lib/online";

const COLORS = [
  { key: "random", label: "Acak", icon: "◐" },
  { key: "white", label: "Putih", icon: "♔" },
  { key: "black", label: "Hitam", icon: "♚" },
] as const;

export function ChallengeForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(createChallengeAction, { error: null });

  return (
    <form action={action} className="space-y-8">
      <fieldset>
        <legend className="mb-3 text-sm font-medium text-muted">Kontrol waktu (menit + detik tambahan per langkah)</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {TIME_CONTROLS.map((t, i) => (
            <label key={t.key} className="cursor-pointer">
              <input type="radio" name="tc" value={t.key} defaultChecked={i === 2} className="peer sr-only" />
              <div className="rounded-xl border border-line bg-surface-2 px-3 py-4 text-center transition peer-checked:border-gold peer-checked:bg-gold/10 peer-focus-visible:ring-2 peer-focus-visible:ring-gold hover:border-muted">
                <div className="text-xl font-semibold tabular">{t.label}</div>
                <div className="mt-0.5 text-xs text-muted">{t.kind}</div>
              </div>
            </label>
          ))}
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

      {state.error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-gold px-4 py-3.5 font-semibold text-ink transition hover:bg-gold-strong disabled:opacity-60"
      >
        {pending ? "Membuat tantangan…" : "Buat tautan tantangan"}
      </button>
      <p className="text-center text-xs text-muted">
        Kirim tautannya ke teman. Lawan harus sudah terdaftar sebagai pemain. Game online tidak memiliki undo.
      </p>
    </form>
  );
}

"use client";

import { useActionState, useState } from "react";
import { createLeagueAction, type LeagueFormState } from "../actions";
import { LEAGUE_TIME_CONTROLS } from "@/lib/online";

const field = "w-full rounded-xl border border-line bg-ink px-3 py-3 text-base sm:py-2.5 sm:text-sm focus:border-gold focus:outline-none";
const label = "mb-1.5 block text-sm font-medium text-muted";

export function LeagueForm({ defaults }: { defaults: { registrationUntil: string; firstRoundAt: string } }) {
  const [state, action, pending] = useActionState<LeagueFormState, FormData>(createLeagueAction, { error: null });
  const [mode, setMode] = useState<"dated" | "session">("dated");

  return (
    <form action={action} className="space-y-7">
      <div>
        <label htmlFor="name" className={label}>Nama liga</label>
        <input id="name" name="name" required minLength={3} maxLength={60} placeholder="mis. Liga Jumat Malam" className={field} />
      </div>

      <div>
        <label htmlFor="description" className={label}>Keterangan (opsional)</label>
        <textarea id="description" name="description" maxLength={500} rows={2} placeholder="Aturan tambahan, hadiah, dsb." className={field} />
      </div>

      <fieldset>
        <legend className={label}>Kontrol waktu</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {LEAGUE_TIME_CONTROLS.map((t, i) => (
            <label key={t.key} className="cursor-pointer">
              <input type="radio" name="tc" value={t.key} defaultChecked={i === 1} className="peer sr-only" />
              <div className="rounded-xl border border-line bg-surface-2 px-2 py-3 text-center transition peer-checked:border-gold peer-checked:bg-gold/10 peer-focus-visible:ring-2 peer-focus-visible:ring-gold">
                <div className="font-semibold tabular">{t.label}</div>
                <div className="text-xs text-muted">{t.kind}</div>
              </div>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={label}>Cara bermain ronde</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(
            [
              ["dated", "Per tanggal", "Tiap ronde punya tanggal & jam sendiri, mis. tiap Sabtu 20.00."],
              ["session", "Satu sesi", "Semua ronde dalam satu acara; ronde berikutnya dibuka otomatis."],
            ] as const
          ).map(([value, title, desc]) => (
            <label key={value} className="cursor-pointer">
              <input
                type="radio"
                name="mode"
                value={value}
                checked={mode === value}
                onChange={() => setMode(value)}
                className="peer sr-only"
              />
              <div className="h-full rounded-xl border border-line bg-surface-2 p-3 transition peer-checked:border-gold peer-checked:bg-gold/10 peer-focus-visible:ring-2 peer-focus-visible:ring-gold">
                <div className="font-semibold">{title}</div>
                <div className="mt-0.5 text-xs leading-relaxed text-muted">{desc}</div>
              </div>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="registration_until" className={label}>Batas pendaftaran (WIB)</label>
          <input id="registration_until" name="registration_until" type="datetime-local" required defaultValue={defaults.registrationUntil} className={field} />
        </div>
        <div>
          <label htmlFor="first_round_at" className={label}>{mode === "dated" ? "Ronde 1 mulai (WIB)" : "Sesi mulai (WIB)"}</label>
          <input id="first_round_at" name="first_round_at" type="datetime-local" required defaultValue={defaults.firstRoundAt} className={field} />
        </div>
        {mode === "dated" && (
          <div>
            <label htmlFor="interval_days" className={label}>Jarak antar malam main</label>
            <select id="interval_days" name="interval_days" defaultValue="7" className={field}>
              {[1, 2, 3, 7, 14].map((d) => (
                <option key={d} value={d}>{d === 1 ? "Tiap hari" : d === 7 ? "Tiap minggu (7 hari)" : d === 14 ? "Dua minggu sekali" : `Tiap ${d} hari`}</option>
              ))}
            </select>
          </div>
        )}
        {mode === "dated" && (
          <div>
            <label htmlFor="rounds_per_night" className={label}>Ronde per malam</label>
            <select id="rounds_per_night" name="rounds_per_night" defaultValue="1" className={field}>
              {[1, 2, 3, 4, 5, 6].map((r) => (
                <option key={r} value={r}>{r === 1 ? "1 ronde (1 game per pemain)" : `${r} ronde (${r} game per pemain)`}</option>
              ))}
            </select>
          </div>
        )}
        {mode === "dated" && (
          <div>
            <label htmlFor="break_min" className={label}>Jeda antar game di malam yang sama</label>
            <select id="break_min" name="break_min" defaultValue="3" className={field}>
              {[2, 3, 5, 10, 15].map((m) => <option key={m} value={m}>{m} menit</option>)}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="max_players" className={label}>Maks. peserta</label>
          <input id="max_players" name="max_players" type="number" min={2} max={20} defaultValue={10} className={field} />
        </div>
        <div>
          <label htmlFor="open_before_min" className={label}>Room dibuka sebelum mulai</label>
          <select id="open_before_min" name="open_before_min" defaultValue="15" className={field}>
            {[5, 10, 15, 30, 60].map((m) => <option key={m} value={m}>{m} menit</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="grace_min" className={label}>Toleransi telat (lalu WO)</label>
          <select id="grace_min" name="grace_min" defaultValue="10" className={field}>
            {[5, 10, 15, 20, 30].map((m) => <option key={m} value={m}>{m} menit</option>)}
          </select>
        </div>
      </div>

      <div className="space-y-3">
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface-2 p-3">
          <input type="checkbox" name="double" className="mt-1 size-4 accent-[var(--gold)]" />
          <span>
            <span className="font-medium">Double round-robin</span>
            <span className="block text-xs text-muted">Setiap pasangan bertemu 2× dengan warna ditukar. Durasi liga 2× lipat.</span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface-2 p-3">
          <input type="checkbox" name="join" defaultChecked className="mt-1 size-4 accent-[var(--gold)]" />
          <span>
            <span className="font-medium">Saya ikut bermain</span>
            <span className="block text-xs text-muted">Hilangkan centang bila Anda hanya pengelola.</span>
          </span>
        </label>
      </div>

      {state.error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-gold px-4 py-3.5 font-semibold text-on-accent transition hover:bg-gold-strong disabled:opacity-60"
      >
        {pending ? "Membuat liga…" : "Buat liga & buka pendaftaran"}
      </button>
      <p className="text-center text-xs text-muted">
        Bila lebih dari 1 ronde per malam: ronde pertama mulai di jam yang Anda pilih, game berikutnya dibuka begitu
        kedua pemain selesai dengan game sebelumnya (setelah jeda). Pasangan yang sama tidak bertemu 2× di malam yang
        sama.
      </p>
      <p className="text-center text-xs text-muted">
        Jadwal belum dibuat sekarang. Setelah pendaftaran, Anda mengacak jadwal (tabel Berger) dan mempublikasikannya.
      </p>
    </form>
  );
}

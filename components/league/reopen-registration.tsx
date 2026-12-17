"use client";

import { useState } from "react";
import type { LeagueRow } from "@/lib/league/types";
import { formatDateTime, isoToWibInput, wibInputToIso } from "@/lib/league/time";

interface Props {
  league: LeagueRow;
  busy: boolean;
  rpc: (fn: string, args: Record<string, unknown>) => Promise<unknown>;
  className?: string;
}

/** Batas daftar yang diusulkan: batas lama bila masih di depan, kalau tidak satu jam sebelum ronde pertama. */
function suggestDeadline(league: LeagueRow): string {
  const now = Date.now();
  const first = Date.parse(league.first_round_at);
  if (Date.parse(league.registration_until) > now) return isoToWibInput(league.registration_until);
  return isoToWibInput(new Date(first - 3_600_000 > now ? first - 3_600_000 : first).toISOString());
}

/** Pengelola membuka lagi pendaftaran setelah jadwal dibuat atau dipublikasikan, selama belum ada room yang dibuka. */
export function ReopenRegistration({ league, busy, rpc, className = "" }: Props) {
  const [until, setUntil] = useState<string | null>(null);

  if (until === null) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => setUntil(suggestDeadline(league))}
        className={`w-full rounded-xl border border-line bg-surface-2 px-3 py-3 text-sm transition hover:border-muted disabled:opacity-40 sm:py-2 ${className}`}
      >
        🔓 Buka kembali pendaftaran
      </button>
    );
  }

  return (
    <form
      className={`space-y-3 rounded-xl border border-gold/50 bg-gold/10 p-3 text-sm ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        void rpc("reopen_league", { p_league_id: league.id, p_registration_until: wibInputToIso(until) }).then(() => setUntil(null));
      }}
    >
      <p>
        Jadwal sekarang <b>dihapus</b>, peserta tetap terdaftar, dan tautan liga menerima pemain baru lagi.
        {league.status === "active" && " Peserta diberi tahu bahwa jadwal ditarik."} Setelah itu acak dan publikasikan lagi sebelum{" "}
        {formatDateTime(league.first_round_at)}.
      </p>
      <label className="block text-xs text-muted">
        Batas pendaftaran baru (WIB)
        <input
          type="datetime-local"
          required
          value={until}
          max={isoToWibInput(league.first_round_at)}
          onChange={(e) => setUntil(e.target.value)}
          className="mt-1 w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-base text-text sm:py-2 sm:text-sm"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} className="flex-1 rounded-lg bg-gold px-4 py-2.5 font-medium text-on-accent disabled:opacity-40 sm:flex-none">
          Ya, buka pendaftaran
        </button>
        <button type="button" onClick={() => setUntil(null)} className="rounded-lg border border-line px-4 py-2.5">
          Tidak
        </button>
      </div>
    </form>
  );
}

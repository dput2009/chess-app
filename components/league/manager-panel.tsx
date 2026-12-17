"use client";

import { useState } from "react";
import type { PlayerInfo } from "@/lib/online";
import type { LeagueRow, MemberRow } from "@/lib/league/types";
import { formatDayMonth, isoToWibInput, wibInputToIso } from "@/lib/league/time";
import { ReopenRegistration } from "./reopen-registration";

interface Props {
  league: LeagueRow;
  members: MemberRow[];
  allPlayers: PlayerInfo[] | null;
  busy: boolean;
  onLoadPlayers: () => void;
  rpc: (fn: string, args: Record<string, unknown>) => Promise<unknown>;
}

const field = "w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-base sm:py-2 sm:text-sm";
const btn = "rounded-xl border border-line bg-surface-2 px-3 py-3 text-sm transition hover:border-muted disabled:opacity-40 sm:py-2";

/** Alat pengelola sebelum liga dimulai: peserta, jadwal, acak, publikasi, batal. */
export function ManagerPanel({ league, members, allPlayers, busy, onLoadPlayers, rpc }: Props) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [pick, setPick] = useState("");
  const [off, setOff] = useState<string[]>(league.off_dates);
  const [offPick, setOffPick] = useState("");
  const memberIds = new Set(members.map((m) => m.player_id));
  const candidates = (allPlayers ?? []).filter((p) => !memberIds.has(p.id));
  const count = members.filter((m) => m.status === "registered").length;
  const id = league.id;

  return (
    <section className="rounded-2xl border border-gold/40 bg-surface">
      <header className="border-b border-line px-4 py-3">
        <h2 className="font-semibold">Panel pengelola</h2>
        <p className="text-xs text-muted">
          {league.status === "registration"
            ? "Buat jadwal kapan saja — pendaftaran otomatis ditutup. Jadwal masih bisa diacak ulang sebelum dipublikasikan."
            : "Pendaftaran tertutup: tautan liga tidak menerima pemain baru. Periksa jadwal di bawah, acak ulang bila perlu, lalu publikasikan."}
        </p>
      </header>

      <div className="grid gap-2 p-4 sm:grid-cols-2">
        <button
          type="button"
          disabled={busy || count < 2}
          onClick={() => void rpc("generate_league_schedule", { p_league_id: id })}
          className={`${btn} ${league.status === "registration" ? "border-gold bg-gold font-semibold text-on-accent hover:border-gold" : ""}`}
        >
          {league.status === "registration" ? `🎲 Acak & buat jadwal (${count} peserta)` : "🎲 Acak ulang jadwal"}
        </button>
        {league.status === "pairing" && !confirmPublish && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmPublish(true)}
            className={`${btn} border-gold bg-gold font-semibold text-on-accent hover:border-gold`}
          >
            ✓ Publikasikan & kunci jadwal
          </button>
        )}
        {league.status === "pairing" && confirmPublish && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gold/50 bg-gold/10 p-3 text-sm sm:order-last sm:col-span-2">
            <span className="min-w-0 flex-1 basis-56">
              Publikasikan untuk {count} peserta? Pendaftaran tetap tertutup dan semua peserta diberi tahu jadwalnya.
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirmPublish(false);
                void rpc("publish_league", { p_league_id: id });
              }}
              className="rounded-lg bg-gold px-4 py-2.5 font-medium text-on-accent disabled:opacity-40"
            >
              Ya, publikasikan
            </button>
            <button type="button" onClick={() => setConfirmPublish(false)} className="rounded-lg border border-line px-4 py-2.5">
              Belum
            </button>
          </div>
        )}
        {league.status === "pairing" && <ReopenRegistration league={league} busy={busy} rpc={rpc} className="sm:col-span-2" />}
      </div>

      <details className="border-t border-line" onToggle={(e) => e.currentTarget.open && onLoadPlayers()}>
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Tambah peserta manual</summary>
        <div className="flex gap-2 px-4 pb-4">
          <select value={pick} onChange={(e) => setPick(e.target.value)} className={field}>
            <option value="">{allPlayers === null ? "Memuat…" : candidates.length ? "Pilih pemain…" : "Semua pemain sudah ikut"}</option>
            {candidates.map((p) => (
              <option key={p.id} value={p.id}>
                {p.display_name} (@{p.username})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy || !pick}
            onClick={() => {
              void rpc("set_league_member", { p_league_id: id, p_player_id: pick, p_member: true });
              setPick("");
            }}
            className="shrink-0 rounded-lg bg-gold px-4 text-sm font-medium text-on-accent disabled:opacity-40"
          >
            Tambah
          </button>
        </div>
        {league.status === "pairing" && (
          <p className="px-4 pb-4 text-xs text-muted">Mengubah peserta akan menghapus jadwal yang sudah diacak.</p>
        )}
      </details>

      <details className="border-t border-line">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Ubah jadwal & aturan room</summary>
        <form
          className="grid gap-3 px-4 pb-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            void rpc("update_league_schedule", {
              p_league_id: id,
              p_registration_until: wibInputToIso(String(fd.get("registration_until"))),
              p_first_round_at: wibInputToIso(String(fd.get("first_round_at"))),
              p_round_interval_days: league.schedule_mode === "dated" ? Number(fd.get("interval_days")) : null,
              p_open_before_min: Number(fd.get("open_before_min")),
              p_grace_min: Number(fd.get("grace_min")),
              p_rounds_per_night: league.schedule_mode === "dated" ? Number(fd.get("rounds_per_night")) : null,
              p_session_break_min: Number(fd.get("break_min")),
              // tanggal yang sudah dipilih tetapi belum ditekan "Tambah" ikut disimpan
              p_off_dates: league.schedule_mode === "dated" ? [...new Set([...off, ...(offPick ? [offPick] : [])])].sort() : null,
            });
          }}
        >
          <label className="text-xs text-muted">
            Batas pendaftaran (WIB)
            <input name="registration_until" type="datetime-local" required defaultValue={isoToWibInput(league.registration_until)} className={`${field} mt-1`} />
          </label>
          <label className="text-xs text-muted">
            {league.schedule_mode === "dated" ? "Ronde 1 mulai (WIB)" : "Sesi mulai (WIB)"}
            <input name="first_round_at" type="datetime-local" required defaultValue={isoToWibInput(league.first_round_at)} className={`${field} mt-1`} />
          </label>
          {league.schedule_mode === "dated" && (
            <label className="text-xs text-muted">
              Jarak antar malam main (hari)
              <input name="interval_days" type="number" min={1} max={30} defaultValue={league.round_interval_days ?? 7} className={`${field} mt-1`} />
            </label>
          )}
          {league.schedule_mode === "dated" && (
            <label className="text-xs text-muted">
              Game per pemain per malam
              <input name="rounds_per_night" type="number" min={1} max={6} defaultValue={league.rounds_per_night} className={`${field} mt-1`} />
            </label>
          )}
          {league.schedule_mode === "dated" && (
            <div className="text-xs text-muted sm:col-span-2">
              <label htmlFor="off_pick">Tanggal libur (malam berikutnya bergeser)</label>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {off.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setOff(off.filter((x) => x !== d))}
                    aria-label={`Hapus libur ${formatDayMonth(d)}`}
                    className="rounded-full border border-line bg-surface-2 px-3 py-2 text-sm text-text hover:border-danger/60 sm:py-1"
                  >
                    {formatDayMonth(d)} ✕
                  </button>
                ))}
                <input
                  id="off_pick"
                  type="date"
                  value={offPick}
                  min={isoToWibInput(league.first_round_at).slice(0, 10)}
                  onChange={(e) => setOffPick(e.target.value)}
                  className="rounded-lg border border-line bg-ink px-3 py-2.5 text-base sm:py-2 sm:text-sm"
                />
                <button
                  type="button"
                  disabled={!offPick}
                  onClick={() => {
                    setOff([...new Set([...off, offPick])].sort());
                    setOffPick("");
                  }}
                  className="rounded-lg border border-line px-3 py-2.5 text-sm disabled:opacity-40 sm:py-2"
                >
                  Tambah
                </button>
              </div>
            </div>
          )}
          <label className="text-xs text-muted">
            Jeda antar game (menit)
            <input name="break_min" type="number" min={1} max={30} defaultValue={league.session_break_min} className={`${field} mt-1`} />
          </label>
          <label className="text-xs text-muted">
            Room dibuka sebelum mulai (menit)
            <input name="open_before_min" type="number" min={5} max={120} defaultValue={league.open_before_min} className={`${field} mt-1`} />
          </label>
          <label className="text-xs text-muted">
            Toleransi telat (menit)
            <input name="grace_min" type="number" min={2} max={30} defaultValue={league.grace_min} className={`${field} mt-1`} />
          </label>
          <div className="flex items-end">
            <button disabled={busy} className="w-full rounded-lg bg-gold px-4 py-2.5 text-sm font-medium text-on-accent disabled:opacity-40">
              Simpan jadwal
            </button>
          </div>
          {league.status === "pairing" && (
            <p className="text-xs text-muted sm:col-span-2">
              Menyimpan akan menghitung ulang jam semua pertandingan (jam yang diatur manual ikut terhapus). Mengubah
              jumlah game per malam mengacak ulang jadwal. Memperpanjang batas pendaftaran membuka pendaftaran lagi dan menghapus jadwal.
            </p>
          )}
        </form>
      </details>

      <div className="border-t border-line p-4">
        {confirmCancel ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-danger/50 bg-danger/10 p-3 text-sm">
            <span className="flex-1">Batalkan liga ini? Pendaftaran & jadwal dihapus, tidak bisa dikembalikan.</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void rpc("cancel_league", { p_league_id: id })}
              className="rounded-lg bg-danger px-4 py-2 font-medium text-white"
            >
              Ya, batalkan
            </button>
            <button type="button" onClick={() => setConfirmCancel(false)} className="rounded-lg border border-line px-4 py-2">
              Tidak
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmCancel(true)} className="text-sm text-muted hover:text-danger">
            Batalkan liga…
          </button>
        )}
      </div>
    </section>
  );
}

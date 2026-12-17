import type { FixtureRow, LeagueRow } from "./types";

/** Semua jadwal liga ditampilkan & diinput dalam WIB (Asia/Jakarta, UTC+7, tanpa DST). */
export const TZ = "Asia/Jakarta";
const WIB_OFFSET = "+07:00";

const dateFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: TZ,
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const timeFmt = new Intl.DateTimeFormat("id-ID", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "Sab, 20 Des 2026" */
export function formatDate(iso: string): string {
  return dateFmt.format(new Date(iso));
}

/** "20.00 WIB" */
export function formatTime(iso: string): string {
  return `${timeFmt.format(new Date(iso))} WIB`;
}

/** "Sab, 20 Des 2026 · 20.00 WIB" */
export function formatDateTime(iso: string): string {
  return `${formatDate(iso)} · ${formatTime(iso)}`;
}

/** Nilai <input type="datetime-local"> (dibaca sebagai WIB) → ISO dengan offset +07:00. */
export function wibInputToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const iso = `${value}:00${WIB_OFFSET}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

/** ISO → nilai <input type="datetime-local"> dalam WIB. */
export function isoToWibInput(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 7 * 3_600_000);
  return d.toISOString().slice(0, 16);
}

/** Hitung mundur ringkas: "2 hari 3 jam", "1:05:03", "4:09". */
export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (days > 0) return h > 0 ? `${days} hari ${h} jam` : `${days} hari`;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export type FixturePhase =
  | { kind: "waiting_previous" } // mode sesi: menunggu ronde sebelumnya selesai
  | { kind: "before_open"; opensAt: number }
  | { kind: "open"; startsAt: number; deadline: number }
  | { kind: "playing" }
  | { kind: "finished" };

/** Fase room sebuah fixture menurut waktu sekarang (tampilan saja — server yang memutuskan). */
export function fixturePhase(
  f: Pick<FixtureRow, "status" | "opens_at" | "scheduled_at">,
  league: Pick<LeagueRow, "grace_min">,
  now: number,
): FixturePhase {
  if (f.status === "playing") return { kind: "playing" };
  if (f.status === "done" || f.status === "forfeit" || f.status === "annulled") return { kind: "finished" };
  if (!f.scheduled_at || !f.opens_at) return { kind: "waiting_previous" };
  const opensAt = Date.parse(f.opens_at);
  const startsAt = Date.parse(f.scheduled_at);
  const deadline = startsAt + league.grace_min * 60_000;
  if (f.status === "scheduled" && now < opensAt) return { kind: "before_open", opensAt };
  return { kind: "open", startsAt, deadline };
}

/** ISO untuk "sekarang + jam" (dipanggil di server component dinamis, setelah `connection()`). */
export function isoFromNow(hours: number): string {
  return new Date(Date.now() + hours * 3_600_000).toISOString();
}

/** Nilai datetime-local "N hari lagi pukul HH:00 WIB". */
export function wibInputDaysFromNow(days: number, hour: number): string {
  return `${isoToWibInput(isoFromNow(days * 24)).slice(0, 10)}T${String(hour).padStart(2, "0")}:00`;
}

/** Malam ke berapa (0-based) sebuah ronde, bila ada R ronde per malam. */
export function nightOf(round: number, roundsPerNight: number): number {
  return Math.floor((round - 1) / Math.max(1, roundsPerNight));
}

/** Jumlah malam untuk seluruh ronde. */
export function nightCount(totalRounds: number, roundsPerNight: number): number {
  return totalRounds <= 0 ? 0 : nightOf(totalRounds, roundsPerNight) + 1;
}

/** Jam mulai malam ke-n (0-based) pada liga per tanggal. Tanggal libur (WIB, YYYY-MM-DD) dilewati. */
export function nightStartIso(firstRoundAt: string, intervalDays: number, night: number, offDates: string[] = []): string {
  const off = new Set(offDates);
  let left = night;
  for (let k = 0; ; k++) {
    const iso = new Date(Date.parse(firstRoundAt) + k * Math.max(1, intervalDays) * 86_400_000).toISOString();
    // tiap tanggal libur melewati paling banyak satu calon malam, jadi perulangan ini selalu selesai
    if (off.has(isoToWibInput(iso).slice(0, 10))) continue;
    if (left-- === 0) return iso;
  }
}

/** "2026-12-24" → "24 Des" */
export function formatDayMonth(date: string): string {
  return new Intl.DateTimeFormat("id-ID", { timeZone: TZ, day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00${WIB_OFFSET}`));
}

/** Perkiraan durasi game (untuk kalender): 2 × waktu dasar + 40 langkah × increment × 2. */
export function estimatedGameMs(base_ms: number, inc_ms: number): number {
  return 2 * base_ms + 80 * inc_ms;
}

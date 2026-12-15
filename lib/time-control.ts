/** Kontrol waktu untuk tantangan teman. Aturan batasnya sama dengan private.valid_challenge_time di database. */

export type TimeControl = { baseMs: number; incMs: number };

export const MAX_MINUTES = 180;
export const MAX_INCREMENT = 60;
/** Di bawah ini wajib ada tambahan waktu: tiap langkah menempuh jaringan, dan lag belum dikompensasi. */
export const MIN_MINUTES_WITHOUT_INCREMENT = 3;

export const DEFAULT_TIME_KEY = "10+5";

export const TIME_GROUPS = [
  { name: "Bullet", hint: "sangat cepat", keys: ["1+1", "2+1"] },
  { name: "Blitz", hint: "cepat", keys: ["3+0", "3+2", "5+0", "5+3"] },
  { name: "Rapid", hint: "sedang", keys: ["10+0", "10+5", "15+0", "15+10"] },
  { name: "Klasik", hint: "santai", keys: ["25+0", "30+0", "30+20", "60+0"] },
] as const;

export function checkTimeControl(minutes: number, increment: number): { value: TimeControl } | { error: string } {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_MINUTES)
    return { error: `Waktu per pemain harus 1–${MAX_MINUTES} menit (bilangan bulat).` };
  if (!Number.isInteger(increment) || increment < 0 || increment > MAX_INCREMENT)
    return { error: `Tambahan per langkah harus 0–${MAX_INCREMENT} detik (bilangan bulat).` };
  if (minutes < MIN_MINUTES_WITHOUT_INCREMENT && increment < 1)
    return { error: `Di bawah ${MIN_MINUTES_WITHOUT_INCREMENT} menit wajib ada tambahan minimal 1 detik per langkah.` };
  return { value: { baseMs: minutes * 60_000, incMs: increment * 1000 } };
}

/** Baca "menit+detik", mis. "10+5". */
export function parseTimeKey(key: string): { value: TimeControl } | { error: string } {
  const m = /^(\d{1,3})\+(\d{1,3})$/.exec(key);
  return m ? checkTimeControl(Number(m[1]), Number(m[2])) : { error: "Pilih kontrol waktu." };
}

/** Kategori menurut perkiraan durasi per pemain untuk 40 langkah. */
export function timeCategory(minutes: number, increment: number): string {
  const seconds = minutes * 60 + increment * 40;
  if (seconds < 180) return "Bullet";
  if (seconds < 480) return "Blitz";
  if (seconds < 1500) return "Rapid";
  return "Klasik";
}

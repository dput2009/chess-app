"use client";

import { useEffect, useRef } from "react";
import { Chess } from "chess.js";
import type { ShoutDetail } from "@/components/shout-overlay";
import { isFxOn, subscribeFx } from "@/lib/game-fx";

/**
 * Suara game: "mulai" saat permainan dimulai, "skak" (acak dari dua rekaman) setiap ada langkah
 * baru yang membuat raja diserang ("skak mat" bila langkah itu mengakhiri permainan), "menyerah" saat salah satu pemain menyerah. Melihat langkah lama atau mundur langkah tidak berbunyi.
 * Suara dan label teksnya bisa dimatikan sendiri-sendiri di menu akun (lib/game-fx.ts).
 */
const SOUNDS = { start: ["/sounds/start.m4a"], check: ["/sounds/check-1.m4a", "/sounds/check-2.m4a"], mate: ["/sounds/check-1.m4a", "/sounds/check-2.m4a"], resign: ["/sounds/resign.m4a"] } as const;
type Kind = keyof typeof SOUNDS;

const cache = new Map<string, HTMLAudioElement>();

function audioFor(src: string): HTMLAudioElement {
  let audio = cache.get(src);
  if (!audio) {
    audio = new Audio(src);
    audio.preload = "auto";
    audio.volume = 0.85;
    cache.set(src, audio);
  }
  return audio;
}

export function playSound(kind: Kind) {
  if (typeof window === "undefined") return;
  if (!isFxOn("sound")) {
    window.dispatchEvent(new CustomEvent<ShoutDetail>("bidak:shout", { detail: { kind, ms: 1500 } }));
    return;
  }
  const list = SOUNDS[kind];
  const src = list[Math.floor(Math.random() * list.length)];
  const audio = audioFor(src);
  audio.currentTime = 0;
  // Label teks ikut muncul (juga saat suara dimatikan atau autoplay ditolak browser).
  const ms = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : 1500;
  window.dispatchEvent(new CustomEvent<ShoutDetail>("bidak:shout", { detail: { kind, ms } }));
  // Browser bisa menolak autoplay sebelum ada interaksi pengguna; abaikan saja.
  void audio.play().catch(() => {});
}

/** "mate" bila skakmat (permainan selesai), "check" bila skak biasa (permainan lanjut), null bila tidak skak. */
function checkKind(fen: string): "check" | "mate" | null {
  try {
    const c = new Chess(fen);
    return c.isCheckmate() ? "mate" : c.inCheck() ? "check" : null;
  } catch {
    return null;
  }
}

/**
 * @param fen     posisi terkini (bukan posisi yang sedang dilihat di riwayat)
 * @param ply     jumlah langkah posisi terkini
 * @param started permainan sudah berjalan (online: status active; lawan komputer: sudah pilih warna/level)
 * @param resigned permainan berakhir karena menyerah
 */
export function useGameSounds({ fen, ply, started, resigned = false }: { fen: string; ply: number; started: boolean; resigned?: boolean }) {
  const prev = useRef<{ ply: number; started: boolean } | null>(null);
  const prevResigned = useRef<boolean | null>(null);

  // Muat semua suara di awal supaya langsung berbunyi dan durasinya diketahui (untuk teks).
  // Dimatikan di tengah suara: hentikan seketika. Selama mati, file suara tidak diunduh.
  useEffect(() => {
    const sync = () => {
      if (!isFxOn("sound")) {
        for (const audio of cache.values()) audio.pause();
        return;
      }
      for (const list of Object.values(SOUNDS)) for (const src of list) if (!cache.has(src)) audioFor(src).load();
    };
    sync();
    return subscribeFx(sync);
  }, []);

  // Bunyi hanya saat berubah menjadi "menyerah", bukan saat membuka game yang sudah selesai.
  useEffect(() => {
    if (prevResigned.current === false && resigned) playSound("resign");
    prevResigned.current = resigned;
  }, [resigned]);

  useEffect(() => {
    const p = prev.current;
    prev.current = { ply, started };
    if (!started) return;
    if (p === null) {
      if (ply === 0) playSound("start"); // halaman dibuka tepat di awal permainan
      return;
    }
    if (!p.started || (ply === 0 && p.ply > 0)) {
      playSound("start"); // baru mulai, atau permainan baru setelah reset
      return;
    }
    if (ply > p.ply) {
      const kind = checkKind(fen);
      if (kind) playSound(kind); // skakmat hanya sekali "SKAK MAT", bukan "skak" lagi
    }
  }, [fen, ply, started]);
}

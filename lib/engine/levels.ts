// Level lawan komputer 1–8 → pengaturan Stockfish.
// Stockfish "Skill Level" minimum 0 masih terlalu kuat untuk pemula, jadi level 1–3 ditambah
// peluang memilih langkah legal acak (randomRate). Tidak ada klaim rating Elo: angka itu
// bergantung pada perangkat dan tidak terkalibrasi.

export interface AiLevel {
  level: number;
  name: string;
  skill: number; // Stockfish Skill Level 0–20
  depth: number; // batas kedalaman pencarian
  movetimeMs: number; // batas waktu pikir engine
  randomRate: number; // peluang langkah acak (0–1)
  minDelayMs: number; // jeda minimum agar balasan tidak terasa instan
}

export const AI_LEVELS: readonly AiLevel[] = [
  { level: 1, name: "Pemula", skill: 0, depth: 1, movetimeMs: 50, randomRate: 0.4, minDelayMs: 500 },
  { level: 2, name: "Santai", skill: 0, depth: 1, movetimeMs: 100, randomRate: 0.2, minDelayMs: 500 },
  { level: 3, name: "Pelajar", skill: 2, depth: 2, movetimeMs: 150, randomRate: 0.08, minDelayMs: 500 },
  { level: 4, name: "Klub", skill: 5, depth: 4, movetimeMs: 200, randomRate: 0, minDelayMs: 450 },
  { level: 5, name: "Menengah", skill: 8, depth: 6, movetimeMs: 300, randomRate: 0, minDelayMs: 400 },
  { level: 6, name: "Kuat", skill: 12, depth: 9, movetimeMs: 400, randomRate: 0, minDelayMs: 350 },
  { level: 7, name: "Ahli", skill: 16, depth: 13, movetimeMs: 600, randomRate: 0, minDelayMs: 300 },
  { level: 8, name: "Maksimal", skill: 20, depth: 18, movetimeMs: 1000, randomRate: 0, minDelayMs: 0 },
];

export function aiLevel(level: number): AiLevel {
  return AI_LEVELS[Math.min(AI_LEVELS.length, Math.max(1, Math.round(level))) - 1];
}

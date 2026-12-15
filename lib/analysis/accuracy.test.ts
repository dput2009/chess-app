import { describe, expect, it } from "vitest";
import {
  CHECKMATE_CP, classify, formatEval, moveAccuracy, packEvals, reviewGame, sameEvals, unpackEvals, winPercent, type Eval,
} from "./accuracy";

const cp = (n: number, best: string | null = null): Eval => ({ cp: n, mate: null, best });
const mate = (n: number, best: string | null = null): Eval => ({ cp: null, mate: n, best });

describe("winPercent", () => {
  it("seimbang = 50, simetris, dan dibatasi ±1000 cp", () => {
    expect(winPercent(cp(0))).toBe(50);
    expect(winPercent(cp(100))).toBeCloseTo(59.1, 1);
    expect(winPercent(cp(250)) + winPercent(cp(-250))).toBeCloseTo(100, 9);
    expect(winPercent(cp(3000))).toBe(winPercent(cp(1000)));
    expect(winPercent(mate(3))).toBe(winPercent(cp(1000)));
    expect(winPercent(mate(-1))).toBe(winPercent(cp(-1000)));
  });
  it("skakmat di papan = 100 atau 0", () => {
    expect(winPercent(cp(CHECKMATE_CP))).toBe(100);
    expect(winPercent(cp(-CHECKMATE_CP))).toBe(0);
  });
});

describe("moveAccuracy", () => {
  it("tidak rugi = 100; makin besar rugi makin rendah", () => {
    expect(moveAccuracy(50, 50)).toBe(100);
    expect(moveAccuracy(50, 70)).toBe(100);
    // 103.16681·e^(−0.0435442·10) − 3.16692 + 1 = 64.58
    expect(moveAccuracy(60, 50)).toBeCloseTo(64.58, 1);
    expect(moveAccuracy(100, 0)).toBe(0);
    expect(moveAccuracy(60, 55)).toBeGreaterThan(moveAccuracy(60, 50));
  });
});

describe("classify", () => {
  it("ambang 5/10/15 poin persen", () => {
    expect(classify(60, 56, false)).toBe("good");
    expect(classify(60, 55, false)).toBe("inaccuracy");
    expect(classify(60, 50, false)).toBe("mistake");
    expect(classify(60, 45, false)).toBe("blunder");
    expect(classify(60, 45, true)).toBe("best");
  });
});

describe("reviewGame", () => {
  const uci = ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6"];

  it("permainan sempurna = 100 untuk kedua pihak", () => {
    const r = reviewGame([...uci.map((u) => cp(20, u)), cp(20)], uci);
    expect(r.white.accuracy).toBeCloseTo(100, 6);
    expect(r.black.accuracy).toBeCloseTo(100, 6);
    expect(r.white.acpl).toBe(0);
    expect(r.moves.every((m) => m.cls === "best")).toBe(true);
  });

  it("blunder dihitung pada pemain yang melangkah, bukan lawannya", () => {
    // Hitam (ply 4) menjatuhkan +20 menjadi +600
    const r = reviewGame([cp(20), cp(20), cp(20), cp(20), cp(600), cp(600), cp(600)], uci);
    expect(r.moves[3]).toMatchObject({ color: "b", cls: "blunder" });
    expect(r.black.blunder).toBe(1);
    expect(r.white.blunder).toBe(0);
    expect(r.white.accuracy).toBe(100);
    expect(r.black.accuracy!).toBeLessThan(70);
    expect(r.black.acpl).toBe(Math.round(580 / 3));
  });

  it("membalik +300 menjadi −300 = blunder Putih", () => {
    const r = reviewGame([cp(300), cp(-300), cp(-300), cp(-300), cp(-300), cp(-300), cp(-300)], uci);
    expect(r.moves[0].cls).toBe("blunder");
    expect(r.white.blunder).toBe(1);
  });

  it("berjalan dari kalah mat ke skakmat tidak dihitung kesalahan besar", () => {
    const r = reviewGame([mate(-2), mate(-1), cp(-CHECKMATE_CP)], ["a2a3", "d8h4"]);
    expect(r.white.blunder).toBe(0);
    expect(r.black.accuracy).toBe(100);
    expect(r.wins.at(-1)).toBe(0);
  });

  it("hitung manual: rata-rata berbobot dan harmonik", () => {
    // 2 ply → jendela 2, satu langkah per pemain → akurasi game = akurasi langkahnya
    const r = reviewGame([cp(0), cp(-200), cp(-200)], ["a2a3", "e7e5"]);
    expect(r.white.accuracy).toBeCloseTo(moveAccuracy(50, winPercent(cp(-200))), 9);
  });

  it("pemain yang belum melangkah tidak punya akurasi; panjang data harus cocok", () => {
    expect(reviewGame([cp(0), cp(0)], ["e2e4"]).black.accuracy).toBeNull();
    expect(() => reviewGame([cp(0)], ["e2e4"])).toThrow("ANALYSIS_LENGTH_MISMATCH");
  });

  it("game panjang tetap di rentang 0–100", () => {
    const long = Array.from({ length: 120 }, () => "e2e4");
    const evals = Array.from({ length: 121 }, (_, i) => cp(Math.round(400 * Math.sin(i))));
    const r = reviewGame(evals, long);
    for (const p of [r.white, r.black]) {
      expect(p.accuracy!).toBeGreaterThanOrEqual(0);
      expect(p.accuracy!).toBeLessThanOrEqual(100);
    }
  });
});

describe("format & simpan", () => {
  it("menulis evaluasi", () => {
    expect([cp(130), cp(-40), cp(0), cp(-3), mate(5), mate(-3), cp(CHECKMATE_CP)].map(formatEval)).toEqual([
      "+1,3", "−0,4", "0,0", "0,0", "M5", "−M3", "#",
    ]);
  });
  it("bolak-balik pack/unpack dan perbandingan", () => {
    const e = [cp(12, "e2e4"), mate(-2, "a7a6"), cp(0)];
    expect(sameEvals(unpackEvals(packEvals(e)), e)).toBe(true);
    expect(sameEvals(e, [cp(13, "e2e4"), mate(-2, "a7a6"), cp(0)])).toBe(false);
  });
});

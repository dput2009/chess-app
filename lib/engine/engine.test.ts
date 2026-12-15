import { describe, expect, it } from "vitest";
import { parseBestMove, parseInfo } from "./uci";
import { takebackLength } from "./takeback";
import { AI_LEVELS, aiLevel } from "./levels";

describe("parseInfo", () => {
  it("membaca skor cp, depth dan pv", () => {
    const i = parseInfo(
      "info depth 8 seldepth 10 multipv 1 score cp -24 nodes 21818 nps 198345 hashfull 4 time 110 pv e7e6 b1c3 d7d5",
    );
    expect(i).toEqual({ depth: 8, multipv: 1, cp: -24, mate: null, pv: ["e7e6", "b1c3", "d7d5"] });
  });
  it("membaca skor mat", () => {
    expect(parseInfo("info depth 1 seldepth 2 multipv 1 score mate 1 nodes 107 time 1 pv d1d8")?.mate).toBe(1);
    expect(parseInfo("info depth 5 score mate -2 pv a1a2")?.mate).toBe(-2);
  });
  it("mengabaikan baris info tanpa skor", () => {
    expect(parseInfo("info string NNUE evaluation using nn-61e7af4bb97d.nnue")).toBeNull();
    expect(parseInfo("info depth 3 currmove e2e4 currmovenumber 1")).toBeNull();
    expect(parseInfo("readyok")).toBeNull();
  });
});

describe("parseBestMove", () => {
  it("membaca bestmove + ponder", () => {
    expect(parseBestMove("bestmove e7e5 ponder g1f3")).toEqual({ best: "e7e5", ponder: "g1f3" });
    expect(parseBestMove("bestmove e7e8q")).toEqual({ best: "e7e8q", ponder: null });
  });
  it("(none) saat tidak ada langkah legal", () => {
    expect(parseBestMove("bestmove (none)")).toEqual({ best: null, ponder: null });
  });
  it("baris lain → null", () => {
    expect(parseBestMove("info depth 1")).toBeNull();
  });
});

describe("takebackLength", () => {
  it("pemain putih", () => {
    expect(takebackLength(0, "w")).toBeNull();
    expect(takebackLength(1, "w")).toBe(0); // komputer belum membalas → batalkan langkah saya
    expect(takebackLength(2, "w")).toBe(0); // batalkan balasan komputer + langkah saya
    expect(takebackLength(5, "w")).toBe(4);
    expect(takebackLength(6, "w")).toBe(4);
  });
  it("pemain hitam", () => {
    expect(takebackLength(0, "b")).toBeNull();
    expect(takebackLength(1, "b")).toBeNull(); // hanya langkah pembuka komputer
    expect(takebackLength(2, "b")).toBe(1);
    expect(takebackLength(3, "b")).toBe(1);
    expect(takebackLength(4, "b")).toBe(3);
  });
});

describe("AI_LEVELS", () => {
  it("8 level, makin tinggi makin kuat", () => {
    expect(AI_LEVELS).toHaveLength(8);
    for (let i = 1; i < AI_LEVELS.length; i++) {
      expect(AI_LEVELS[i].skill).toBeGreaterThanOrEqual(AI_LEVELS[i - 1].skill);
      expect(AI_LEVELS[i].depth).toBeGreaterThanOrEqual(AI_LEVELS[i - 1].depth);
      expect(AI_LEVELS[i].randomRate).toBeLessThanOrEqual(AI_LEVELS[i - 1].randomRate);
    }
  });
  it("aiLevel membatasi rentang", () => {
    expect(aiLevel(0).level).toBe(1);
    expect(aiLevel(99).level).toBe(8);
  });
});

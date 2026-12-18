import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { repetitionCount } from "./repetition";

function fensOf(moves: string[], start?: string) {
  const g = new Chess(start);
  const fens = [g.fen()];
  for (const m of moves) {
    g.move(m);
    fens.push(g.fen());
  }
  return { g, fens };
}

describe("repetitionCount", () => {
  it("menghitung posisi berulang 1 → 2 → 3, selaras dengan chess.js", () => {
    const cycle = ["Nf3", "Nf6", "Ng1", "Ng8"];
    expect(repetitionCount(fensOf([]).fens)).toBe(1);
    expect(repetitionCount(fensOf(cycle).fens)).toBe(2);
    const { g, fens } = fensOf([...cycle, ...cycle]);
    expect(repetitionCount(fens)).toBe(3);
    expect(g.isThreefoldRepetition()).toBe(true);
  });

  it("posisi di tengah siklus dihitung sendiri", () => {
    expect(repetitionCount(fensOf(["Nf3", "Nf6", "Ng1", "Ng8", "Nf3"]).fens)).toBe(2);
  });

  it("hilangnya hak rokade membuat posisi berbeda", () => {
    // Raja bolak-balik: papan sama dengan awal, tetapi hak rokade Putih hilang.
    const start = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";
    const { fens } = fensOf(["Ke2", "Kd8", "Ke1", "Ke8"], start);
    expect(repetitionCount(fens)).toBe(1);
  });

  it("daftar kosong = 0", () => {
    expect(repetitionCount([])).toBe(0);
  });
});

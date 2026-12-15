import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { boardOutcome, canPossiblyMate, describeOutcome, parseUci, timeoutOutcome } from "./status";

function play(moves: string[], fen?: string) {
  const g = new Chess(fen);
  for (const m of moves) g.move(m);
  return g;
}

describe("boardOutcome", () => {
  it("posisi awal belum selesai", () => {
    expect(boardOutcome(new Chess())).toBeNull();
  });

  it("fool's mate → hitam menang skakmat", () => {
    const g = play(["f3", "e5", "g4", "Qh4#"]);
    expect(boardOutcome(g)).toEqual({ result: "0-1", termination: "checkmate" });
  });

  it("scholar's mate → putih menang skakmat", () => {
    const g = play(["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "Qxf7#"]);
    expect(boardOutcome(g)).toEqual({ result: "1-0", termination: "checkmate" });
  });

  it("stalemate → remis", () => {
    const g = new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    expect(boardOutcome(g)).toEqual({ result: "1/2-1/2", termination: "stalemate" });
  });

  it("raja lawan raja → materi tidak cukup", () => {
    const g = new Chess("8/8/8/4k3/8/8/8/4K3 w - - 0 1");
    expect(boardOutcome(g)?.termination).toBe("insufficient_material");
  });

  it("posisi berulang 3 kali → remis", () => {
    const g = play(["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8"]);
    expect(boardOutcome(g)).toEqual({ result: "1/2-1/2", termination: "threefold" });
  });

  it("aturan 50 langkah → remis", () => {
    const g = new Chess("8/8/8/4k3/8/8/8/R3K3 w - - 100 80");
    expect(boardOutcome(g)?.termination).toBe("fifty_moves");
  });
});

describe("aturan khusus (validasi chess.js)", () => {
  it("en passant", () => {
    const g = play(["e4", "a6", "e5", "d5"]);
    const m = g.move("exd6");
    expect(m.isEnPassant()).toBe(true);
    expect(g.get("d5")).toBeUndefined();
  });

  it("rokade pendek & panjang", () => {
    const fen = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";
    expect(new Chess(fen).move({ from: "e1", to: "g1" }).san).toBe("O-O");
    expect(new Chess(fen).move({ from: "e1", to: "c1" }).san).toBe("O-O-O");
  });

  it("rokade ditolak saat raja diskak", () => {
    const g = new Chess("r3k2r/8/8/8/8/8/4r3/R3K2R w KQkq - 0 1");
    expect(() => g.move({ from: "e1", to: "g1" })).toThrow();
  });

  it("promosi pion ke kuda (underpromotion)", () => {
    const g = new Chess("8/P7/8/8/8/8/8/k6K w - - 0 1");
    g.move({ from: "a7", to: "a8", promotion: "n" });
    expect(g.get("a8")).toEqual({ type: "n", color: "w" });
  });

  it("langkah ilegal ditolak", () => {
    expect(() => new Chess().move({ from: "e2", to: "e5" })).toThrow();
  });
});

describe("timeoutOutcome", () => {
  it("lawan masih punya ratu → yang kehabisan waktu kalah", () => {
    const g = new Chess("8/8/8/4k3/8/8/8/3QK3 b - - 0 1");
    expect(timeoutOutcome(g, "b")).toEqual({ result: "1-0", termination: "timeout" });
  });

  it("lawan hanya raja → remis walau waktu habis", () => {
    const g = new Chess("8/8/8/4k3/8/8/8/3QK3 w - - 0 1");
    expect(timeoutOutcome(g, "w")).toEqual({ result: "1/2-1/2", termination: "timeout" });
  });
});

describe("canPossiblyMate", () => {
  it.each([
    ["8/8/8/4k3/8/8/8/3NK3 w - - 0 1", false], // R+K
    ["8/8/8/4k3/8/8/8/2BNK3 w - - 0 1", true], // R+G+K
    ["8/8/8/4k3/8/8/4P3/4K3 w - - 0 1", true], // pion
  ])("%s → %s", (fen, expected) => {
    expect(canPossiblyMate(new Chess(fen), "w")).toBe(expected);
  });
});

describe("util", () => {
  it("parseUci", () => {
    expect(parseUci("e2e4")).toEqual({ from: "e2", to: "e4" });
    expect(parseUci("e7e8q")).toEqual({ from: "e7", to: "e8", promotion: "q" });
    expect(parseUci("e2e9")).toBeNull();
  });

  it("describeOutcome", () => {
    expect(describeOutcome({ result: "1-0", termination: "checkmate" })).toBe("Putih menang — Skakmat");
    expect(describeOutcome({ result: "1/2-1/2", termination: "stalemate" })).toContain("stalemate");
  });
});

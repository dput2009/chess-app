import { describe, expect, it } from "vitest";
import { buildPgn, replayPgn, replayUci } from "./pgn";

const FOOLS_MATE = ["f2f3", "e7e5", "g2g4", "d8h4"];

describe("pgn", () => {
  it("replayUci menghasilkan fen per ply", () => {
    const r = replayUci(FOOLS_MATE);
    expect(r.fens).toHaveLength(5);
    expect(r.history.map((m) => m.san)).toEqual(["f3", "e5", "g4", "Qh4#"]);
    expect(r.game.isCheckmate()).toBe(true);
  });

  it("replayUci berhenti pada langkah ilegal", () => {
    expect(replayUci(["e2e4", "e2e4"]).fens).toHaveLength(2);
  });

  it("buildPgn → replayPgn bolak-balik konsisten", () => {
    const pgn = buildPgn(FOOLS_MATE, { Event: "Uji", White: "A", Black: "B", Result: "0-1" });
    const r = replayPgn(pgn);
    expect(r.headers.White).toBe("A");
    expect(r.headers.Result).toBe("0-1");
    expect(r.fens).toEqual(replayUci(FOOLS_MATE).fens);
  });

  it("replayPgn untuk PGN tanpa langkah", () => {
    const r = replayPgn('[Event "Kosong"]\n\n*');
    expect(r.fens).toHaveLength(1);
    expect(r.history).toHaveLength(0);
  });

  it("replayPgn menolak PGN rusak", () => {
    expect(() => replayPgn("1. e4 e5 2. Ke9")).toThrow();
  });
});

import { describe, expect, it } from "vitest";
import { badgeKinds, squareCell } from "./badges";

describe("badgeKinds", () => {
  it("skakmat: pemenang mahkota, yang kalah #", () => {
    expect(badgeKinds({ result: "1-0", termination: "checkmate" })).toEqual({ w: "win", b: "mate" });
    expect(badgeKinds({ result: "0-1", termination: "checkmate" })).toEqual({ w: "mate", b: "win" });
  });
  it("menyerah: bendera putih di raja yang kalah", () => {
    expect(badgeKinds({ result: "0-1", termination: "resign" })).toEqual({ w: "resign", b: "win" });
  });
  it("waktu habis: jam di raja yang kalah", () => {
    expect(badgeKinds({ result: "1-0", termination: "timeout" })).toEqual({ w: "win", b: "timeout" });
  });
  it("remis apa pun sebabnya: ½ di kedua raja", () => {
    for (const termination of ["stalemate", "agreement", "threefold", "timeout"] as const) {
      expect(badgeKinds({ result: "1/2-1/2", termination })).toEqual({ w: "draw", b: "draw" });
    }
  });
  it("walkover: tanda kalah umum", () => {
    expect(badgeKinds({ result: "1-0", termination: "forfeit" })).toEqual({ w: "win", b: "lose" });
  });
});

describe("squareCell", () => {
  it("papan dari sisi putih", () => {
    expect(squareCell("a8", "white")).toEqual({ col: 0, row: 0 });
    expect(squareCell("e1", "white")).toEqual({ col: 4, row: 7 });
  });
  it("papan dibalik (sisi hitam)", () => {
    expect(squareCell("a8", "black")).toEqual({ col: 7, row: 7 });
    expect(squareCell("e1", "black")).toEqual({ col: 3, row: 0 });
  });
});

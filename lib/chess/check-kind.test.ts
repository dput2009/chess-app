import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { checkKind } from "./check-kind";
import { SOUNDS } from "../use-game-sounds";

const after = (moves: string[], start?: string) => {
  const g = new Chess(start);
  for (const m of moves) g.move(m);
  return g.fen();
};

describe("checkKind", () => {
  it("skak biasa: raja diserang tetapi masih ada langkah sah", () => {
    expect(checkKind(after(["e4", "f5", "Qh5+"]))).toBe("check"); // hanya g6 yang menolong
    expect(checkKind(after(["e4", "d5", "Bb5+"]))).toBe("check");
  });

  it("skakmat: raja diserang dan tidak ada langkah sah", () => {
    expect(checkKind(after(["f3", "e5", "g4", "Qh4#"]))).toBe("mate"); // mat dua langkah
    expect(checkKind(after(["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "Qxf7#"]))).toBe("mate"); // mat gembala
    expect(checkKind(after(["Re8#"], "6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1"))).toBe("mate"); // mat baris belakang
  });

  it("skak yang hanya bisa dijawab dengan menutup garis serang tetap skak, bukan mat", () => {
    // Sama seperti mat baris belakang, tetapi gajah d6 bisa menutup di f8.
    const fen = after(["Re8+"], "6k1/5ppp/3b4/8/8/8/8/4R1K1 w - - 0 1");
    expect(new Chess(fen).moves()).toEqual(["Bf8"]);
    expect(checkKind(fen)).toBe("check");
  });

  it("bidak terpaku tidak dihitung sebagai penolong", () => {
    // Gajah b4 menskak raja e1. Kuda e2 bisa menutup di c3, kecuali ia terpaku oleh benteng e8.
    const bebas = "6k1/8/8/8/1b6/8/4NP2/3BKR2 w - - 0 1";
    expect(new Chess(bebas).moves()).toEqual(["Nc3"]);
    expect(checkKind(bebas)).toBe("check");
    const terpaku = "4r1k1/8/8/8/1b6/8/4NP2/3BKR2 w - - 0 1";
    expect(new Chess(terpaku).moves()).toEqual([]);
    expect(checkKind(terpaku)).toBe("mate");
  });

  it("pat bukan skak: tidak ada suara", () => {
    const pat = "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1";
    expect(new Chess(pat).isStalemate()).toBe(true);
    expect(checkKind(pat)).toBeNull();
  });

  it("posisi biasa dan FEN rusak: null", () => {
    expect(checkKind(new Chess().fen())).toBeNull();
    expect(checkKind("bukan fen")).toBeNull();
  });
});

describe("aturan langkah sah dari chess.js", () => {
  it("rokade dilarang saat skak, melewati petak yang diserang, atau menuju petak yang diserang", () => {
    const moves = (fen: string) => new Chess(fen).moves();
    expect(moves("4k3/8/8/8/8/8/8/4K2R w K - 0 1")).toContain("O-O");
    expect(moves("4k3/8/8/8/8/4r3/8/4K2R w K - 0 1")).not.toContain("O-O"); // raja sedang diskak
    expect(moves("4k3/8/8/8/8/5r2/8/4K2R w K - 0 1")).not.toContain("O-O"); // f1 dilewati, diserang
    expect(moves("4k3/8/8/8/8/6r1/8/4K2R w K - 0 1")).not.toContain("O-O"); // g1 tujuan, diserang
  });

  it("raja tidak boleh melangkah ke petak yang diserang", () => {
    expect(new Chess("4k3/8/8/8/8/8/r7/4K3 w - - 0 1").moves().sort()).toEqual(["Kd1", "Kf1"]);
  });
});

describe("rekaman suara", () => {
  it('"skak" dan "skakmat" memakai rekaman berbeda, masing-masing satu', () => {
    expect(SOUNDS.check).toEqual(["/sounds/check.m4a"]);
    expect(SOUNDS.mate).toEqual(["/sounds/mate.m4a"]);
  });
});

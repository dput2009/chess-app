import { describe, expect, it } from "vitest";
import { computeStandings, formatPoints, type StandingFixture } from "./standings";

const fx = (white_id: string, black_id: string, result: StandingFixture["result"], status: StandingFixture["status"] = "done"): StandingFixture => ({
  white_id,
  black_id,
  result,
  status,
});

describe("computeStandings", () => {
  it("menghitung poin, M/S/K, dan mengabaikan fixture yang belum selesai", () => {
    const rows = computeStandings(
      [{ id: "a" }, { id: "b" }, { id: "c" }],
      [fx("a", "b", "1-0"), fx("b", "c", "1/2-1/2"), fx("c", "a", null, "scheduled")],
    );
    expect(rows.map((r) => [r.playerId, r.points, r.played, r.wins, r.draws, r.losses])).toEqual([
      ["a", 1, 1, 1, 0, 0],
      ["b", 0.5, 2, 0, 1, 1],
      ["c", 0.5, 1, 0, 1, 0],
    ]);
    // b dan c seri di semua kriteria → berbagi peringkat 2
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 2]);
  });

  it("Sonneborn-Berger memecah seri poin", () => {
    // a dan b sama-sama 2 poin; a mengalahkan pemain yang lebih kuat
    const rows = computeStandings(
      [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }],
      [
        fx("a", "c", "1-0"), fx("a", "d", "1-0"), fx("b", "a", "1-0"),
        fx("b", "d", "1-0"), fx("c", "b", "1-0"), fx("c", "d", "1-0"),
      ],
    );
    // a: 2 (kalahkan c[2], d[0]) → SB 2 ; b: 2 (kalahkan a[2], d[0]) → SB 2 ; c: 2 (kalahkan b[2], d[0]) → SB 2
    expect(rows.slice(0, 3).every((r) => r.points === 2 && r.sb === 2)).toBe(true);
    // siklus a>c>b>a: pertemuan langsung juga seri → berbagi peringkat 1
    expect(rows.slice(0, 3).map((r) => r.rank)).toEqual([1, 1, 1]);
    expect(rows[3]).toMatchObject({ playerId: "d", rank: 4, points: 0 });
  });

  it("SB lebih tinggi menang meski poin sama", () => {
    const rows = computeStandings(
      [{ id: "a" }, { id: "b" }, { id: "c" }],
      [fx("a", "c", "1-0"), fx("b", "a", "1/2-1/2"), fx("c", "b", "1/2-1/2"), fx("a", "b", "1/2-1/2")],
    );
    // a: 1 + ½ + ½ = 2 ; b: ½ + ½ + ½ = 1.5 ; c: ½
    expect(rows[0].playerId).toBe("a");
    expect(rows[1].playerId).toBe("b");
  });

  it("pertemuan langsung memecah seri poin & SB", () => {
    // a dan b: 1½ poin, SB 1¾ — a menang di pertemuan langsung
    const rows = computeStandings(
      [{ id: "b" }, { id: "a" }, { id: "c" }, { id: "d" }],
      [fx("a", "b", "1-0"), fx("a", "c", "0-1"), fx("a", "d", "1/2-1/2"), fx("b", "c", "1/2-1/2"), fx("b", "d", "1-0"), fx("c", "d", "1-0")],
    );
    const a = rows.find((r) => r.playerId === "a")!;
    const b = rows.find((r) => r.playerId === "b")!;
    expect(a.points).toBe(b.points);
    expect(a.sb).toBe(b.sb);
    expect(a).toMatchObject({ points: 1.5, sb: 1.75, h2h: 1, rank: 2 });
    expect(b).toMatchObject({ points: 1.5, sb: 1.75, h2h: 0, rank: 3 });
    expect(rows.map((r) => r.playerId)).toEqual(["c", "a", "b", "d"]);
  });

  it("WO dihitung; WO ganda 0-0 = keduanya kalah; annulled diabaikan", () => {
    const rows = computeStandings(
      [{ id: "a" }, { id: "b" }, { id: "c", withdrawn: true }],
      [fx("a", "b", "1-0", "forfeit"), fx("a", "c", "0-0", "forfeit"), fx("b", "c", "0-1", "annulled")],
    );
    const a = rows.find((r) => r.playerId === "a")!;
    const c = rows.find((r) => r.playerId === "c")!;
    expect(a).toMatchObject({ points: 1, wins: 1, losses: 1, played: 2 });
    expect(c).toMatchObject({ points: 0, played: 1, losses: 1, withdrawn: true });
  });

  it("pemain mundur berada di bawah bila nilainya sama", () => {
    const rows = computeStandings([{ id: "a", withdrawn: true }, { id: "b" }], []);
    expect(rows.map((r) => r.playerId)).toEqual(["b", "a"]);
    expect(rows.map((r) => r.rank)).toEqual([1, 1]);
  });
});

describe("formatPoints", () => {
  it("menampilkan setengah poin", () => {
    expect(formatPoints(0)).toBe("0");
    expect(formatPoints(0.5)).toBe("½");
    expect(formatPoints(2.5)).toBe("2½");
    expect(formatPoints(3)).toBe("3");
  });
});

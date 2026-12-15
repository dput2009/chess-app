import { describe, expect, it } from "vitest";
import { clockAfterMove, clockState, formatClock, sideToMove } from "./clock";

const T0 = Date.parse("2026-12-15T10:00:00.000Z");
const base = { status: "active", white_ms: 300_000, black_ms: 300_000, inc_ms: 3_000 };

describe("clock", () => {
  it("giliran dari ply", () => {
    expect(sideToMove(0)).toBe("w");
    expect(sideToMove(1)).toBe("b");
    expect(sideToMove(2)).toBe("w");
  });

  it("jam belum berjalan sebelum kedua pemain melangkah", () => {
    const g = { ...base, ply: 1, last_move_at: new Date(T0).toISOString() };
    expect(clockState(g, T0 + 60_000)).toEqual({ whiteMs: 300_000, blackMs: 300_000, running: null });
    expect(clockAfterMove(g, T0 + 60_000)).toEqual({ whiteMs: 300_000, blackMs: 300_000, thinkMs: 0 });
  });

  it("jam pihak yang giliran berkurang sesuai waktu berlalu", () => {
    const g = { ...base, ply: 2, last_move_at: new Date(T0).toISOString() };
    expect(clockState(g, T0 + 12_500)).toEqual({ whiteMs: 287_500, blackMs: 300_000, running: "w" });
  });

  it("increment ditambahkan setelah melangkah", () => {
    const g = { ...base, ply: 3, last_move_at: new Date(T0).toISOString() };
    expect(clockAfterMove(g, T0 + 10_000)).toEqual({ whiteMs: 300_000, blackMs: 293_000, thinkMs: 10_000 });
  });

  it("waktu habis → null (tidak boleh melangkah)", () => {
    const g = { ...base, ply: 4, white_ms: 5_000, last_move_at: new Date(T0).toISOString() };
    expect(clockAfterMove(g, T0 + 5_000)).toBeNull();
    expect(clockAfterMove(g, T0 + 4_999)).not.toBeNull();
  });

  it("game selesai → jam berhenti", () => {
    const g = { ...base, status: "finished", ply: 10, last_move_at: new Date(T0).toISOString() };
    expect(clockState(g, T0 + 99_000).running).toBeNull();
  });

  it("format", () => {
    expect(formatClock(300_000)).toBe("5:00");
    expect(formatClock(65_400)).toBe("1:05");
    expect(formatClock(9_870)).toBe("0:09.8");
    expect(formatClock(-50)).toBe("0:00.0");
  });
});

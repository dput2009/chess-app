import { describe, expect, it } from "vitest";
import { TOAST, toastPlace, type Box } from "./toast-place";

const overlaps = (p: { x: number; y: number }, b: Box) =>
  p.x - TOAST.width / 2 < b.right && p.x + TOAST.width / 2 > b.left && p.y < b.bottom && p.y + TOAST.height > b.top;

describe("toastPlace", () => {
  const phone = { width: 360, height: 740 };
  const land = { width: 740, height: 360 };

  it("HP tegak: di atas papan", () => {
    const board = { left: 8, right: 352, top: 125, bottom: 469 };
    const p = toastPlace(board, phone);
    expect(p).toEqual({ x: 180, y: 8 });
    expect(overlaps(p, board)).toBe(false);
  });

  it("HP tegak yang sudah digulir: di bawah papan", () => {
    const board = { left: 8, right: 352, top: 4, bottom: 348 };
    const p = toastPlace(board, phone);
    expect(p.y).toBe(356);
    expect(overlaps(p, board)).toBe(false);
  });

  it("HP mendatar yang sudah digulir: di samping papan", () => {
    const board = { left: 12, right: 345, top: 10, bottom: 343 };
    const p = toastPlace(board, land);
    expect(overlaps(p, board)).toBe(false);
    expect(p.x + TOAST.width / 2).toBeLessThanOrEqual(land.width);
  });

  it("tidak keluar dari layar sempit dan aman tanpa papan", () => {
    expect(toastPlace({ left: 0, right: 100, top: 80, bottom: 180 }, phone).x - TOAST.width / 2).toBeGreaterThanOrEqual(0);
    expect(toastPlace(null, phone)).toEqual({ x: 180, y: 8 });
  });
});

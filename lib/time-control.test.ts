import { describe, expect, it } from "vitest";
import { DEFAULT_TIME_KEY, TIME_GROUPS, checkTimeControl, parseTimeKey, timeCategory } from "./time-control";

describe("kontrol waktu", () => {
  it("semua preset valid dan masuk kategorinya", () => {
    for (const g of TIME_GROUPS)
      for (const key of g.keys) {
        expect(parseTimeKey(key), key).toHaveProperty("value");
        const [m, s] = key.split("+").map(Number);
        expect(timeCategory(m, s), key).toBe(g.name);
      }
    expect(TIME_GROUPS.flatMap((g) => [...g.keys])).toContain(DEFAULT_TIME_KEY);
  });
  it("mengubah menit+detik menjadi milidetik", () => {
    expect(parseTimeKey("15+10")).toEqual({ value: { baseMs: 900_000, incMs: 10_000 } });
  });
  it("menolak nilai di luar batas", () => {
    for (const [m, s] of [[0, 1], [181, 0], [10, 61], [10, -1], [2.5, 1], [NaN, 0]])
      expect(checkTimeControl(m, s)).toHaveProperty("error");
    for (const k of ["", "abc", "10", "10+5x", "custom"]) expect(parseTimeKey(k)).toHaveProperty("error");
  });
  it("di bawah 3 menit wajib ada tambahan", () => {
    expect(checkTimeControl(1, 0)).toHaveProperty("error");
    expect(checkTimeControl(2, 0)).toHaveProperty("error");
    expect(checkTimeControl(1, 1)).toHaveProperty("value");
    expect(checkTimeControl(3, 0)).toHaveProperty("value");
  });
});

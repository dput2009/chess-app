import { describe, expect, it } from "vitest";
import { friendlyError, isStillLive } from "./online";

describe("friendlyError", () => {
  it("memetakan kode error RPC ke pesan", () => {
    expect(friendlyError("ROOM_NOT_OPEN")).toBe("Room belum dibuka.");
  });

  it("tidak tertukar dengan kode yang menjadi bagiannya", () => {
    expect(friendlyError("LEAGUE_NOT_ACTIVE")).toBe("Liga tidak sedang berjalan.");
    expect(friendlyError("NOT_ACTIVE")).toBe("Game sudah tidak berjalan.");
    expect(friendlyError("PLAYER_NOT_FOUND")).toBe("Pemain tidak ditemukan.");
  });

  it("menemukan kode di dalam pesan error yang lebih panjang", () => {
    expect(friendlyError('{"error":"STALE_STATE"}')).toBe("Posisi sudah berubah. Papan diperbarui.");
  });

  it("fallback untuk error tak dikenal", () => {
    expect(friendlyError("boom")).toBe("Terjadi kesalahan. Coba lagi.");
    expect(friendlyError(null)).toBe("Terjadi kesalahan. Coba lagi.");
  });
});

describe("isStillLive", () => {
  const t0 = Date.parse("2026-12-15T10:00:00Z");
  const g = {
    status: "active",
    ply: 4,
    white_ms: 300_000,
    black_ms: 60_000,
    inc_ms: 0,
    started_at: "2026-12-15T09:50:00Z",
    last_move_at: "2026-12-15T10:00:00Z",
  };
  it("hidup selama pihak yang giliran masih punya waktu", () => {
    expect(isStillLive(g, t0 + 299_000)).toBe(true);
    expect(isStillLive(g, t0 + 400_000)).toBe(false);
    expect(isStillLive({ ...g, ply: 5 }, t0 + 130_000)).toBe(false);
  });
  it("jam belum berjalan: dianggap ditinggal setelah 15 menit", () => {
    const fresh = { ...g, ply: 0, last_move_at: null, started_at: "2026-12-15T10:00:00Z" };
    expect(isStillLive(fresh, t0 + 14 * 60_000)).toBe(true);
    expect(isStillLive(fresh, t0 + 16 * 60_000)).toBe(false);
  });
  it("game selesai tidak live", () => expect(isStillLive({ ...g, status: "finished" }, t0)).toBe(false));
});

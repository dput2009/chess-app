import { describe, expect, it } from "vitest";
import { friendlyError } from "./online";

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

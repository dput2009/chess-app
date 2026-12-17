import { describe, expect, it } from "vitest";
import { buildIcs } from "./ics";
import {
  fixturePhase,
  formatCountdown,
  formatDateTime,
  isoToWibInput,
  nightCount,
  nightOf,
  nightStartIso,
  wibInputToIso,
} from "./time";

describe("waktu WIB", () => {
  it("input datetime-local dibaca sebagai WIB", () => {
    const iso = wibInputToIso("2026-12-20T20:00")!;
    expect(new Date(iso).toISOString()).toBe("2026-12-20T13:00:00.000Z");
    expect(wibInputToIso("20-12-2026")).toBeNull();
  });

  it("ISO → input WIB (bolak-balik)", () => {
    expect(isoToWibInput("2026-12-20T13:00:00.000Z")).toBe("2026-12-20T20:00");
    expect(isoToWibInput(wibInputToIso("2026-12-31T23:30")!)).toBe("2026-12-31T23:30");
  });

  it("format tanggal & jam WIB", () => {
    const s = formatDateTime("2026-12-19T13:00:00.000Z");
    expect(s).toContain("19");
    expect(s).toContain("20.00 WIB");
  });

  it("hitung mundur", () => {
    expect(formatCountdown(4 * 60_000 + 9_000)).toBe("4:09");
    expect(formatCountdown(3_903_000)).toBe("1:05:03");
    expect(formatCountdown(2 * 86_400_000 + 3 * 3_600_000)).toBe("2 hari 3 jam");
    expect(formatCountdown(-5)).toBe("0:00");
  });
});

describe("fixturePhase", () => {
  const league = { grace_min: 10 };
  const f = { status: "scheduled" as const, opens_at: "2026-12-20T12:45:00Z", scheduled_at: "2026-12-20T13:00:00Z" };

  it("sebelum room dibuka", () => {
    expect(fixturePhase(f, league, Date.parse("2026-12-20T12:00:00Z"))).toEqual({
      kind: "before_open",
      opensAt: Date.parse(f.opens_at),
    });
  });

  it("room dibuka: batas hadir = mulai + toleransi (juga sebelum server sempat menandai open)", () => {
    expect(fixturePhase(f, league, Date.parse("2026-12-20T12:50:00Z"))).toEqual({
      kind: "open",
      startsAt: Date.parse("2026-12-20T13:00:00Z"),
      deadline: Date.parse("2026-12-20T13:10:00Z"),
    });
  });

  it("mode sesi: belum berjadwal = menunggu ronde sebelumnya", () => {
    expect(fixturePhase({ status: "scheduled", opens_at: null, scheduled_at: null }, league, 0)).toEqual({ kind: "waiting_previous" });
  });

  it("selesai / sedang main", () => {
    expect(fixturePhase({ ...f, status: "forfeit" }, league, 0).kind).toBe("finished");
    expect(fixturePhase({ ...f, status: "playing" }, league, 0).kind).toBe("playing");
  });
});

describe("buildIcs", () => {
  it("membuat VCALENDAR valid dengan pengingat & escape", () => {
    const ics = buildIcs(
      "Liga Kantor",
      [
        {
          uid: "abc@bidak",
          start: "2026-12-20T13:00:00Z",
          end: "2026-12-20T13:30:00Z",
          summary: "Liga Kantor, Ronde 1: vs Budi",
          description: "Room dibuka 15 menit sebelumnya; jangan telat",
          url: "https://contoh.test/match/abc",
          alarmMinutes: 15,
        },
      ],
      new Date("2026-12-15T00:00:00Z"),
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART:20261220T130000Z");
    expect(ics).toContain("SUMMARY:Liga Kantor\\, Ronde 1: vs Budi");
    expect(ics).toContain("TRIGGER:-PT15M");
    expect(ics).toContain("jangan telat");
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
});

describe("ronde per malam", () => {
  it("ronde dikelompokkan per malam", () => {
    expect([1, 2, 3, 4, 5].map((r) => nightOf(r, 2))).toEqual([0, 0, 1, 1, 2]);
    expect([1, 2, 3].map((r) => nightOf(r, 1))).toEqual([0, 1, 2]);
    expect(nightOf(4, 0)).toBe(3); // R tidak valid → dianggap 1
  });

  it("jumlah malam: 18 ronde", () => {
    expect(nightCount(18, 2)).toBe(9);
    expect(nightCount(18, 3)).toBe(6);
    expect(nightCount(18, 4)).toBe(5);
    expect(nightCount(9, 2)).toBe(5);
    expect(nightCount(0, 2)).toBe(0);
  });

  it("jam mulai malam ke-n", () => {
    const first = wibInputToIso("2026-12-17T20:00")!;
    expect(isoToWibInput(nightStartIso(first, 1, 0))).toBe("2026-12-17T20:00");
    expect(isoToWibInput(nightStartIso(first, 1, 8))).toBe("2026-12-25T20:00");
    expect(isoToWibInput(nightStartIso(first, 7, 1))).toBe("2026-12-24T20:00");
    // tanggal libur dilewati, malam sesudahnya bergeser
    const off = ["2026-12-24", "2026-12-25"];
    expect([0, 6, 7, 10].map((n) => isoToWibInput(nightStartIso(first, 1, n, off)).slice(0, 10))).toEqual(["2026-12-17", "2026-12-23", "2026-12-26", "2026-12-29"]);
    expect(isoToWibInput(nightStartIso(first, 7, 1, off)).slice(0, 10)).toBe("2026-12-31");
  });
});

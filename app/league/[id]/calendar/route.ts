import { loadLeague } from "@/lib/league/server";
import { buildIcs } from "@/lib/league/ics";
import { estimatedGameMs } from "@/lib/league/time";

/** Jadwal pertandingan liga milik pengguna (file .ics untuk kalender HP/laptop). */
export async function GET(request: Request, { params }: RouteContext<"/league/[id]/calendar">) {
  const { id } = await params;
  const bundle = await loadLeague(id);
  if (!bundle) return new Response("Liga tidak ditemukan", { status: 404 });
  const { league, fixtures, players, me } = bundle;
  const origin = new URL(request.url).origin;
  const duration = estimatedGameMs(league.base_ms, league.inc_ms);

  const perNight = league.schedule_mode === "dated" ? Math.max(1, league.rounds_per_night) : 1;
  const breakMs = league.session_break_min * 60_000;

  const events = fixtures
    .filter((f) => (f.white_id === me || f.black_id === me) && (f.scheduled_at || f.chain_after) && f.status !== "annulled")
    .map((f) => {
      const opponent = players[f.white_id === me ? f.black_id : f.white_id]?.display_name ?? "lawan";
      const color = f.white_id === me ? "Putih" : "Hitam";
      // Game rangkaian belum punya jam: perkirakan dari urutan di malam itu
      const chained = !f.scheduled_at;
      const start = chained
        ? Date.parse(f.chain_after!) + ((f.round - 1) % perNight) * (duration + breakMs)
        : Date.parse(f.scheduled_at!);
      return {
        uid: `${f.id}@bidak`,
        start: new Date(start).toISOString(),
        end: new Date(start + duration).toISOString(),
        summary: `${league.name} · Ronde ${f.round}: vs ${opponent} (${color})${chained ? " · perkiraan" : ""}`,
        description: chained
          ? `Jam perkiraan. Room dibuka ${league.session_break_min} menit setelah Anda dan lawan selesai dengan game sebelumnya malam ini. Lewat ${league.grace_min} menit dari itu tanpa hadir = kalah WO. Room: ${origin}/match/${f.id}`
          : `Room dibuka ${league.open_before_min} menit sebelumnya. Lewat ${league.grace_min} menit dari jadwal tanpa hadir = kalah WO. Room: ${origin}/match/${f.id}`,
        url: `${origin}/match/${f.id}`,
        alarmMinutes: league.open_before_min,
      };
    });

  const ics = buildIcs(league.name, events);
  const filename = `liga-${league.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "bidak"}.ics`;
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

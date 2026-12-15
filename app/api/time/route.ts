import { connection } from "next/server";

/** Jam server untuk sinkronisasi tampilan jam catur (koreksi selisih jam perangkat). */
export async function GET() {
  await connection();
  return Response.json({ now: Date.now() }, { headers: { "Cache-Control": "no-store" } });
}

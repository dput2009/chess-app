import { connection } from "next/server";
import { createClient } from "@supabase/supabase-js";

/**
 * Health check + keepalive Supabase (dipanggil cron-job.org dan GitHub Actions).
 * Memanggil RPC `ping` dengan publishable key — tidak membaca/membuka data apa pun.
 * 200 = Vercel & Supabase sehat; 503 = Supabase tidak menjawab (mis. project dijeda).
 */
export async function GET() {
  await connection();
  const headers = { "Cache-Control": "no-store" };
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data, error } = await supabase.rpc("ping");
    if (error || data !== "ok") return Response.json({ ok: false }, { status: 503, headers });
    return Response.json({ ok: true }, { headers });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers });
  }
}

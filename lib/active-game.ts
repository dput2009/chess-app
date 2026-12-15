import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isoFromNow } from "@/lib/league/time";

/**
 * Id game online saya yang sedang berjalan, atau null. Fair-play: selama ada, engine (lawan komputer dan
 * analisis) dikunci. Hanya game dengan aktivitas 3 jam terakhir yang dihitung, supaya game yang ditinggal
 * (tidak pernah diklaim habis waktu) tidak mengunci selamanya.
 */
export async function getMyActiveGameId(): Promise<string | null> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  if (!me) return null;
  const since = isoFromNow(-3);
  const { data } = await supabase
    .from("games")
    .select("id")
    .eq("status", "active")
    .or(`white_id.eq.${me},black_id.eq.${me}`)
    .or(`last_move_at.gte.${since},and(last_move_at.is.null,started_at.gte.${since})`)
    .limit(1);
  return data?.[0]?.id ?? null;
}

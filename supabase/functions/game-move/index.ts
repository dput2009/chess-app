// Edge Function: satu-satunya jalur untuk menulis langkah game online.
// Aksi:
//   { action: "move", game_id, uci, expected_ply, blur_ms? }  → validasi chess.js + jam server
//   { action: "claim_timeout", game_id }            → akhiri game bila waktu pihak yang giliran habis
// Tidak ada aksi takeback/undo — sengaja (aturan game online).
import { createClient } from "@supabase/supabase-js";
import { Chess } from "chess.js";
import { boardOutcome, parseUci, timeoutOutcome } from "../_shared/chess-status.ts";
import { clockAfterMove, clockState, clocksRunning, sideToMove } from "../_shared/chess-clock.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const GAME_COLUMNS =
  "id, created_by, white_id, black_id, status, fen, pgn, ply, base_ms, inc_ms, white_ms, black_ms, last_move_at, started_at, ended_at, result, termination, draw_offer_by, invite_code, league_fixture_id, rematch_of, created_at, comments_enabled";

type Game = {
  id: string;
  white_id: string | null;
  black_id: string | null;
  status: string;
  pgn: string;
  ply: number;
  inc_ms: number;
  white_ms: number;
  black_ms: number;
  last_move_at: string | null;
  started_at: string | null;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "UNAUTHORIZED" }, 401);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Verifikasi tanda tangan JWT (ES256) secara lokal via JWKS — cepat, tanpa panggilan ke Auth.
  // Sengaja tidak memakai getUser(): getUser menolak token bila sesi dicabut dari perangkat lain,
  // padahal token masih sah dan pemiliknya sedang bermain.
  const { data: claimsData, error: claimsErr } = await admin.auth.getClaims(token);
  const claims = claimsData?.claims;
  if (claimsErr || !claims?.sub || claims.role !== "authenticated") {
    console.warn("auth_failed", claimsErr?.message ?? "no sub/role", token.slice(0, 3));
    return json({ error: "UNAUTHORIZED" }, 401);
  }
  const me = claims.sub;

  let body: { action?: string; game_id?: string; uci?: string; expected_ply?: number; blur_ms?: number };
  try {
    body = await req.json();
  } catch {
    return json({ error: "BAD_JSON" }, 400);
  }
  const { action, game_id } = body;
  if (typeof game_id !== "string" || !/^[0-9a-f-]{36}$/i.test(game_id)) return json({ error: "BAD_GAME_ID" }, 400);

  const { data: gameRow } = await admin.from("games").select(GAME_COLUMNS).eq("id", game_id).maybeSingle();
  const g = gameRow as Game | null;
  if (!g) return json({ error: "NOT_FOUND" }, 404);
  if (me !== g.white_id && me !== g.black_id) return json({ error: "NOT_PLAYER" }, 403);
  if (g.status !== "active") return json({ error: "NOT_ACTIVE", game: gameRow }, 409);

  const now = Date.now();
  const chess = new Chess();
  if (g.pgn) chess.loadPgn(g.pgn);
  const turn = sideToMove(g.ply);

  // Akhiri karena waktu habis (pihak `turn`). Optimistic lock pada ply.
  async function finishTimeout() {
    const outcome = timeoutOutcome(chess, turn);
    chess.setHeader("Result", outcome.result);
    const { data } = await admin
      .from("games")
      .update({
        status: "finished",
        result: outcome.result,
        termination: "timeout",
        ended_at: new Date(now).toISOString(),
        draw_offer_by: null,
        pgn: chess.pgn(),
        ...(turn === "w" ? { white_ms: 0 } : { black_ms: 0 }),
      })
      .eq("id", g!.id)
      .eq("ply", g!.ply)
      .eq("status", "active")
      .select(GAME_COLUMNS)
      .maybeSingle();
    return data;
  }

  if (action === "claim_timeout") {
    const s = clockState(g, now);
    const remaining = turn === "w" ? s.whiteMs : s.blackMs;
    if (!clocksRunning(g) || remaining > 0) {
      return json({ error: "NOT_EXPIRED", remaining_ms: remaining, server_now: now }, 409);
    }
    const updated = await finishTimeout();
    return json({ ok: true, game: updated, server_now: now });
  }

  if (action !== "move") return json({ error: "BAD_ACTION" }, 400);

  const toMove = turn === "w" ? g.white_id : g.black_id;
  if (me !== toMove) return json({ error: "NOT_YOUR_TURN" }, 409);
  if (body.expected_ply !== g.ply) return json({ error: "STALE_STATE", game: gameRow }, 409);

  const clocks = clockAfterMove(g, now);
  if (!clocks) {
    const updated = await finishTimeout();
    return json({ error: "TIME_OUT", game: updated, server_now: now }, 409);
  }

  const parsed = typeof body.uci === "string" ? parseUci(body.uci) : null;
  if (!parsed) return json({ error: "BAD_MOVE_FORMAT" }, 400);

  let move;
  try {
    move = chess.move(parsed);
  } catch {
    return json({ error: "ILLEGAL_MOVE" }, 422);
  }

  const outcome = boardOutcome(chess);
  if (outcome) chess.setHeader("Result", outcome.result);

  // Fair-play (dilaporkan klien): dibatasi 0 … lama giliran ini menurut server.
  const turnStart = Date.parse(g.last_move_at ?? g.started_at ?? "");
  const turnMs = Number.isFinite(turnStart) ? Math.max(0, now - turnStart) : 0;
  const rawBlur = typeof body.blur_ms === "number" && Number.isFinite(body.blur_ms) ? body.blur_ms : 0;
  const blurMs = Math.round(Math.min(Math.max(rawBlur, 0), turnMs));

  const { data: applied, error: rpcErr } = await admin.rpc("apply_move", {
    p_game_id: g.id,
    p_expected_ply: g.ply,
    p_mover: me,
    p_uci: move.lan,
    p_san: move.san,
    p_fen: chess.fen(),
    p_pgn: chess.pgn(),
    p_white_ms: clocks.whiteMs,
    p_black_ms: clocks.blackMs,
    p_think_ms: clocks.thinkMs,
    p_moved_at: new Date(now).toISOString(),
    p_result: outcome?.result ?? null,
    p_termination: outcome?.termination ?? null,
    p_blur_ms: blurMs,
  });
  if (rpcErr) return json({ error: "DB_ERROR" }, 500);
  if (!applied) return json({ error: "STALE_STATE" }, 409);

  const { data: fresh } = await admin.from("games").select(GAME_COLUMNS).eq("id", g.id).maybeSingle();
  return json({ ok: true, game: fresh, server_now: now });
});

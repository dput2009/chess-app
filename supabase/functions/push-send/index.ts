// Edge Function: kirim antrean notifikasi (private.push_outbox) ke perangkat pemain lewat Web Push.
// Dipanggil hanya oleh database (pg_net) dengan header x-push-secret; bukan oleh browser.
// Secret yang dibutuhkan: PUSH_DISPATCH_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
// Deploy tanpa cek JWT di gateway (--no-verify-jwt): pemanggilnya database, bukan pengguna.
import { createClient } from "@supabase/supabase-js";
import { generateRequestDetails } from "web-push";

type Device = { id: string; endpoint: string; p256dh: string; auth: string };
type Message = { id: number; title: string; body: string; url: string; tag: string; ttl: number; devices: Device[] };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Bandingkan rahasia tanpa membocorkan posisi karakter yang salah lewat waktu respons. */
async function sameSecret(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest("SHA-256", enc.encode(s))));
  const [u, v] = [new Uint8Array(x), new Uint8Array(y)];
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ v[i];
  return diff === 0;
}

const MAX_BATCHES = 5;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  const secret = Deno.env.get("PUSH_DISPATCH_SECRET");
  if (!secret || !(await sameSecret(req.headers.get("x-push-secret") ?? "", secret))) {
    return json({ error: "UNAUTHORIZED" }, 401);
  }

  const vapidDetails = {
    subject: Deno.env.get("VAPID_SUBJECT")!,
    publicKey: Deno.env.get("VAPID_PUBLIC_KEY")!,
    privateKey: Deno.env.get("VAPID_PRIVATE_KEY")!,
  };
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // true = diterima layanan push, "gone" = langganan sudah mati, false = gagal (dicoba lagi oleh cron)
  async function deliver(m: Message, d: Device): Promise<true | false | "gone"> {
    try {
      const r = generateRequestDetails(
        { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
        JSON.stringify({ title: m.title, body: m.body, url: m.url, tag: m.tag }),
        { vapidDetails, TTL: m.ttl, urgency: "high" },
      );
      const res = await fetch(r.endpoint, {
        method: r.method,
        headers: r.headers,
        body: r.body,
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      await res.body?.cancel();
      if (res.ok) return true;
      if (res.status === 404 || res.status === 410) return "gone";
      console.warn("push_failed", m.id, new URL(d.endpoint).hostname, res.status);
      return false;
    } catch (e) {
      console.warn("push_error", m.id, e instanceof Error ? e.message : String(e));
      return false;
    }
  }

  const total = { messages: 0, delivered: 0, gone: 0, failed: 0 };
  for (let i = 0; i < MAX_BATCHES; i++) {
    const { data, error } = await admin.rpc("claim_push_batch", { p_limit: 20 });
    if (error) {
      console.error("claim_failed", error.message);
      return json({ error: "CLAIM_FAILED" }, 500);
    }
    const batch = (data ?? []) as Message[];
    if (batch.length === 0) break;

    const sent: number[] = [];
    const ok = new Set<string>();
    const gone = new Set<string>();
    await Promise.all(
      batch.map(async (m) => {
        const results = await Promise.all(m.devices.map((d) => deliver(m, d)));
        results.forEach((r, k) => {
          if (r === true) ok.add(m.devices[k].id);
          else if (r === "gone") gone.add(m.devices[k].id);
        });
        total.delivered += results.filter((r) => r === true).length;
        const failed = results.filter((r) => r === false).length;
        total.failed += failed;
        // selesai bila sampai ke salah satu perangkat, atau tidak ada lagi yang bisa dicoba
        if (results.includes(true) || failed === 0) sent.push(m.id);
      }),
    );
    total.messages += batch.length;
    total.gone += gone.size;
    const { error: e2 } = await admin.rpc("finish_push_batch", { p_sent: sent, p_ok: [...ok], p_gone: [...gone] });
    if (e2) console.error("finish_failed", e2.message);
  }
  return json(total);
});

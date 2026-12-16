"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  MOVE_CLASS, formatEval, packEvals, sameEvals, type Eval, type GameReview, type PackedEval, type PlayerReview,
} from "@/lib/analysis/accuracy";
import { MARK_COLOR } from "@/lib/analysis/colors";
import { ANALYSIS_DEPTH, ANALYSIS_ENGINE, MIN_PLIES } from "@/lib/analysis/config";
import { friendlyError } from "@/lib/online";
import { createClient } from "@/lib/supabase/client";
import { WinChart, moveLabel } from "./win-chart";

export interface AnalysisInfo {
  kind: "offline" | "online";
  id: string;
  saved: PackedEval[] | null;
  analyzedBy: string | null;
  /** Boleh menimpa analisis tersimpan (pengelola liga / admin). */
  canReplace: boolean;
  /** Game online saya yang sedang berjalan → engine dikunci (fair-play). */
  activeGameId: string | null;
}

interface Props {
  info: AnalysisInfo;
  uci: string[];
  sans: string[];
  evals: Eval[] | null;
  review: GameReview | null;
  onEvals: (evals: Eval[]) => void;
  /** SAN langkah terbaik di posisi sebelum langkah yang sedang dilihat. */
  bestSan: string | null;
  whiteName: string;
  blackName: string;
  ply: number;
  onSelectPly: (ply: number) => void;
}

type Run =
  | { status: "idle" }
  | { status: "running"; done: number; total: number }
  | { status: "error"; message: string };

const pct = (n: number) => `${n.toFixed(1).replace(".", ",")}%`;

/** Analisis engine untuk satu game selesai: tombol hitung, kartu akurasi, grafik, dan penjelasan langkah. */
export function AnalysisPanel(props: Props) {
  const { info, uci, sans, evals, review, onEvals, bestSan, ply, onSelectPly } = props;
  const [run, setRun] = useState<Run>({ status: "idle" });
  const [note, setNote] = useState<string | null>(null);
  const partial = useRef<(Eval | undefined)[]>([]);
  const control = useRef<AbortController | null>(null);

  useEffect(() => () => control.current?.abort(), []);

  async function start() {
    const ac = new AbortController();
    control.current = ac;
    const before = evals;
    setNote(null);
    setRun({ status: "running", done: 0, total: uci.length + 1 });
    try {
      const { analyzePositions } = await import("@/lib/analysis/run");
      const result = await analyzePositions({
        uci,
        partial: partial.current,
        signal: ac.signal,
        onProgress: (done, total) => !ac.signal.aborted && setRun({ status: "running", done, total }),
      });
      if (ac.signal.aborted) return;
      partial.current = [];
      onEvals(result);
      setRun({ status: "idle" });

      const same = before !== null && sameEvals(before, result);
      if (same) return setNote("✓ Hitungan ulang cocok dengan hasil tersimpan.");
      if (before && !info.canReplace) {
        return setNote("⚠ Berbeda dari hasil tersimpan. Yang tampil sekarang hitungan Anda dan tidak disimpan; beri tahu admin atau pengelola liga.");
      }
      const { data, error } = await createClient().rpc("save_game_analysis", {
        p_kind: info.kind,
        p_id: info.id,
        p_engine: ANALYSIS_ENGINE,
        p_depth: ANALYSIS_DEPTH,
        p_evals: packEvals(result),
      });
      if (ac.signal.aborted) return;
      if (error) setNote(`Analisis selesai tetapi gagal disimpan. ${friendlyError(error.message)}`);
      else if (data === "replaced") setNote("Hasil tersimpan berbeda dan sudah diganti dengan hitungan ini.");
    } catch (e) {
      if (ac.signal.aborted) return;
      console.error(e);
      setRun({ status: "error", message: "Analisis terhenti. Tekan lanjutkan; bagian yang sudah dihitung tidak diulang." });
    }
  }

  function cancel() {
    control.current?.abort();
    setRun({ status: "idle" });
  }

  const locked = info.activeGameId !== null;
  const tooShort = uci.length < MIN_PLIES;
  const running = run.status === "running";
  const move = review && ply > 0 ? review.moves[ply - 1] : null;

  return (
    <section aria-label="Analisis permainan" className="space-y-3 border-b border-line px-4 py-3">
      {review && evals && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <PlayerCard name={props.whiteName} icon="♔" data={review.white} />
            <PlayerCard name={props.blackName} icon="♚" data={review.black} />
          </div>
          <WinChart review={review} evals={evals} sans={sans} ply={ply} onSelectPly={onSelectPly} />
          <div className="min-h-14 rounded-xl bg-surface-2 px-3 py-2 text-sm" aria-live="polite">
            {move ? (
              <>
                <div className="font-medium">
                  {moveLabel(ply, sans[ply - 1])}
                  <span style={{ color: MARK_COLOR[move.cls] }}>{MOVE_CLASS[move.cls].glyph}</span>
                  <span className="font-normal text-muted">
                    {" "}
                    · {MOVE_CLASS[move.cls].label} · evaluasi {formatEval(evals[ply])}
                  </span>
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  Peluang menang {move.color === "w" ? "Putih" : "Hitam"} {Math.round(move.before)}% → {Math.round(move.after)}%.
                  {move.cls !== "best" && bestSan && (
                    <>
                      {" "}
                      Langkah terbaik: <b className="font-mono text-text">{bestSan}</b>.
                    </>
                  )}
                </div>
              </>
            ) : (
              <span className="text-xs text-muted">Pilih langkah, atau sentuh grafik, untuk melihat penilaiannya.</span>
            )}
          </div>
        </>
      )}

      {running && (
        <div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span>
              Menganalisis… <span className="tabular text-muted">{run.done}/{run.total} posisi</span>
            </span>
            <button type="button" onClick={cancel} className="rounded-lg px-2 py-1.5 text-xs text-muted hover:bg-surface-2 hover:text-text">
              Batal
            </button>
          </div>
          <div
            role="progressbar"
            aria-label="Kemajuan analisis"
            aria-valuemin={0}
            aria-valuemax={run.total}
            aria-valuenow={run.done}
            className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2"
          >
            <div className="h-full rounded-full bg-gold transition-[width]" style={{ width: `${(run.done / run.total) * 100}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-muted">Biarkan halaman ini terbuka. Di HP bisa 1–2 menit untuk game panjang.</p>
        </div>
      )}

      {run.status === "error" && <p role="alert" className="text-sm text-danger">{run.message}</p>}

      {!running && !review && (
        <>
          <button
            type="button"
            onClick={() => void start()}
            disabled={locked || tooShort}
            className="w-full rounded-xl bg-gold px-4 py-3 font-semibold text-on-accent transition hover:bg-gold-strong disabled:opacity-50"
          >
            {run.status === "error" ? "Lanjutkan analisis" : "Analisis game"}
          </button>
          <p className="text-xs text-muted">
            {tooShort
              ? "Game ini terlalu pendek untuk dinilai (minimal 2 langkah per pemain)."
              : "Hitung akurasi kedua pemain dan tandai langkah yang keliru. Cukup sekali; hasilnya tersimpan."}
          </p>
        </>
      )}

      {locked && (!review || note) && (
        <p className="text-xs text-muted">
          Demi fair-play, engine dikunci selama Anda punya{" "}
          <Link href={`/game/${info.activeGameId}`} className="text-gold hover:underline">
            game online yang berjalan
          </Link>
          .
        </p>
      )}

      {note && <p role="status" className="text-xs text-muted">{note}</p>}

      {review && !running && (
        <p className="text-[11px] leading-relaxed text-muted">
          Perkiraan Stockfish 19 lite, kedalaman {ANALYSIS_DEPTH}
          {info.analyzedBy && `, dihitung oleh ${info.analyzedBy}`}. Angka bisa berbeda dari situs catur lain.{" "}
          <button type="button" onClick={() => void start()} disabled={locked} className="text-gold hover:underline disabled:opacity-50 disabled:no-underline">
            Hitung ulang
          </button>
        </p>
      )}
    </section>
  );
}

function PlayerCard({ name, icon, data }: { name: string; icon: string; data: PlayerReview }) {
  return (
    <div className="min-w-0 rounded-xl bg-surface-2 px-3 py-2">
      <div className="truncate text-xs text-muted">
        <span aria-hidden>{icon}</span> {name}
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold">{data.accuracy === null ? "–" : pct(data.accuracy)}</span>
        <span className="text-[11px] text-muted">akurasi</span>
      </div>
      <dl className="tabular mt-1 flex flex-wrap gap-x-2.5 text-xs">
        {(["blunder", "mistake", "inaccuracy"] as const).map((c) => (
          <div key={c} className="flex gap-1" title={MOVE_CLASS[c].label}>
            <dt className="font-semibold" style={{ color: MARK_COLOR[c] }}>
              <span className="sr-only">{MOVE_CLASS[c].label}</span>
              <span aria-hidden>{MOVE_CLASS[c].glyph}</span>
            </dt>
            <dd>{data[c]}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-0.5 text-[11px] text-muted" title="Rata-rata kerugian per langkah dalam centipawn (100 = satu bidak)">
        rugi rata-rata {data.acpl} cp
      </div>
    </div>
  );
}

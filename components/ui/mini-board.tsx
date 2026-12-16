/** Papan mini statis dari FEN (tanpa JS di klien). Warna petak ikut tema papan pengguna. */
const GLYPH: Record<string, string> = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };

export function MiniBoard({ fen, flip = false, className = "" }: { fen: string | null; flip?: boolean; className?: string }) {
  const rows = (fen ?? "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR").split(" ")[0].split("/");
  const grid: (string | null)[][] = rows.map((r) => {
    const out: (string | null)[] = [];
    for (const ch of r) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) out.push(null);
      else out.push(ch);
    }
    return out;
  });
  const ordered = flip ? grid.slice().reverse().map((r) => r.slice().reverse()) : grid;

  return (
    <div className={`grid aspect-square grid-cols-8 grid-rows-8 overflow-hidden rounded-lg shadow-lg shadow-black/40 ring-1 ring-white/10 [container-type:inline-size] ${className}`} aria-hidden>
      {ordered.flatMap((row, r) =>
        row.map((piece, c) => {
          const light = (r + c) % 2 === 0;
          const white = piece !== null && piece === piece.toUpperCase();
          return (
            <div key={`${r}-${c}`} className="grid min-h-0 place-items-center overflow-hidden" style={{ background: light ? "var(--sq-light)" : "var(--sq-dark)" }}>
              {piece && (
                <span
                  className="leading-none"
                  style={{
                    fontSize: "10cqw",
                    color: white ? "#fbfaf7" : "#14161a",
                    textShadow: white
                      ? "0 0 1px #000, 0 0 1px #000, 0 1px 1px rgba(0,0,0,.6)"
                      : "0 0 1px rgba(255,255,255,.35)",
                  }}
                >
                  {GLYPH[piece.toLowerCase()]}
                </span>
              )}
            </div>
          );
        }),
      )}
    </div>
  );
}

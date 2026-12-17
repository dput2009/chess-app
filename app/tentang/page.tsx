import Link from "next/link";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";

export const metadata: Metadata = { title: "Tentang & lisensi" };

const REPO = "https://github.com/dput2009/chess-app";

type Credit = { name: string; what: string; license: string; href: string };

const CREDITS: Credit[] = [
  {
    name: "Stockfish 19",
    what: "Engine lawan komputer dan analisis, versi stockfish.js 19.0.2 (lite, satu thread)",
    license: "GPL-3.0",
    href: "https://github.com/nmrugg/stockfish.js/tree/v19.0.2",
  },
  {
    name: "Bidak catur Cburnett",
    what: "Gambar bidak di papan, dari Wikimedia Commons",
    license: "GPL / BSD / GFDL / CC BY-SA 3.0",
    href: "https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces",
  },
  { name: "react-chessboard", what: "Papan catur", license: "MIT", href: "https://github.com/Clariity/react-chessboard" },
  { name: "chess.js", what: "Aturan catur dan PGN", license: "BSD-2-Clause", href: "https://github.com/jhlywa/chess.js" },
  { name: "Next.js dan React", what: "Kerangka aplikasi", license: "MIT", href: "https://github.com/vercel/next.js" },
  { name: "Supabase", what: "Database, login, dan realtime", license: "MIT (klien)", href: "https://github.com/supabase/supabase-js" },
  { name: "Geist dan Fraunces", what: "Huruf", license: "SIL OFL 1.1", href: "https://github.com/vercel/geist-font" },
];

export default function AboutPage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Tentang Bidak</h1>
        <p className="mt-3 text-muted">
          Web catur untuk kelompok teman yang tertutup: tantangan lewat tautan, liga, lawan komputer, dan analisis
          akurasi. Proyek pribadi yang tidak terafiliasi dengan Lichess, Chess.com, atau situs catur lain.
        </p>

        <section className="mt-10">
          <h2 className="text-lg font-semibold">Kode sumber dan lisensi</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Kode sumber Bidak terbuka di{" "}
            <a href={REPO} className="text-gold underline-offset-2 hover:underline">
              GitHub
            </a>{" "}
            dengan lisensi{" "}
            <a href={`${REPO}/blob/main/LICENSE`} className="text-gold underline-offset-2 hover:underline">
              GNU GPL versi 3 atau yang lebih baru
            </a>
            . Anda boleh memakai, mengubah, dan membagikannya, asalkan hasil yang dibagikan tetap memakai lisensi
            yang sama dan kode sumbernya ikut tersedia.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-lg font-semibold">Komponen pihak ketiga</h2>
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {CREDITS.map((c) => (
              <li key={c.name} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3">
                <a href={c.href} className="font-medium underline-offset-2 hover:text-gold hover:underline">
                  {c.name}
                </a>
                <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">{c.license}</span>
                <span className="w-full text-sm text-muted">{c.what}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Salinan lisensi engine:{" "}
            <a href="/stockfish/COPYING.txt" className="text-gold underline-offset-2 hover:underline">
              COPYING.txt
            </a>
            . Daftar lengkap dan teks lisensi huruf ada di{" "}
            <a href={`${REPO}/blob/main/THIRD_PARTY_NOTICES.md`} className="text-gold underline-offset-2 hover:underline">
              THIRD_PARTY_NOTICES.md
            </a>
            .
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-lg font-semibold">Akurasi permainan</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Rumus akurasi mengikuti{" "}
            <a href="https://lichess.org/page/accuracy" className="text-gold underline-offset-2 hover:underline">
              metode yang dipublikasikan Lichess
            </a>
            , ditulis ulang tanpa menyalin kodenya. Angkanya perkiraan dari Stockfish 19 lite pada kedalaman 14,
            jadi bisa berbeda dengan angka di situs lain.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-lg font-semibold">Data yang disimpan</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
            <li>Email Anda dipakai untuk login dan tidak ditampilkan ke pemain lain.</li>
            <li>Nama tampilan, username, dan foto profil terlihat oleh anggota lain.</li>
            <li>
              Game online dan liga yang selesai dalam 7 hari terakhir bisa diputar ulang oleh semua anggota. Setelah
              itu hanya oleh pemainnya, anggota liganya, dan admin. Game lawan komputer dan satu layar hanya untuk
              Anda.
            </li>
            <li>
              Untuk fair-play, setiap langkah online mencatat lama berpikir dan lama aplikasi tidak aktif saat giliran
              Anda.
            </li>
            <li>
              Bila Anda menyalakan notifikasi, alamat push perangkat itu disimpan untuk mengirim pesan. Isinya hanya
              nama pemain, nama liga, dan jam main, terenkripsi sampai ke perangkat Anda. Alamat itu dihapus saat
              notifikasi dimatikan atau saat Anda keluar akun di perangkat tersebut.
            </li>
          </ul>
        </section>

        <p className="mt-12 text-sm">
          <Link href="/" className="text-gold underline-offset-2 hover:underline">
            ← Kembali ke beranda
          </Link>
        </p>
      </main>
    </>
  );
}

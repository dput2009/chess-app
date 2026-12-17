import type { PushState } from "@/lib/push";

/** Penjelasan saat notifikasi tidak bisa langsung dinyalakan. */
export function PushHelp({ state, failed = false, className = "" }: { state: PushState; failed?: boolean; className?: string }) {
  const text =
    state === "needs-install"
      ? "iPhone/iPad: buka Bidak di Safari, ketuk Bagikan, pilih “Tambahkan ke Layar Utama”. Buka Bidak dari ikon itu, lalu nyalakan notifikasi."
      : state === "denied"
        ? "Notifikasi diblokir di browser ini. Buka setelan situs (ikon gembok di bilah alamat), izinkan Notifikasi, lalu muat ulang halaman."
        : state === "unsupported"
          ? "Browser ini tidak mendukung notifikasi. Buka Bidak di Chrome, Edge, Firefox, atau Safari, bukan dari dalam aplikasi lain."
          : failed
            ? "Gagal menyalakan notifikasi. Periksa koneksi, lalu coba lagi."
            : null;
  if (!text) return null;
  return <p className={`text-xs leading-relaxed text-muted ${className}`}>{text}</p>;
}

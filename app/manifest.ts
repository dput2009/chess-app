import type { MetadataRoute } from "next";

/** Supaya Bidak bisa dipasang di layar utama. Di iPhone/iPad, notifikasi hanya jalan dari aplikasi yang dipasang. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Bidak — catur bersama teman",
    short_name: "Bidak",
    description: "Main catur online dengan teman, lawan komputer, dan liga tertutup.",
    lang: "id",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0f1115",
    theme_color: "#0f1115",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

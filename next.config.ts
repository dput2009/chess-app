import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Engine Stockfish: nama file berversi → aman di-cache lama di browser/CDN.
  async headers() {
    return [
      {
        source: "/stockfish/:file(stockfish-19-lite-single\\.(?:js|wasm))",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

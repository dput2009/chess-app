import { describe, expect, it } from "vitest";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { config } from "@/proxy";

const runs = (url: string) => unstable_doesMiddlewareMatch({ config, url });

describe("matcher proxy", () => {
  it("berjalan di halaman, termasuk kode undangan yang berakhiran seperti ekstensi file", () => {
    // Dalam string JS titik harus ditulis "\\."; "\." berarti karakter apa pun.
    for (const url of ["/", "/league", "/join/AbCdEfGhk", "/join/AbCdEfGjs", "/join/abcdeico", "/join/abcdem4a"]) {
      expect(runs(url), url).toBe(true);
    }
  });

  it("dilewati untuk aset statis", () => {
    for (const url of ["/sounds/start.m4a", "/stockfish/stockfish.wasm", "/logo.png", "/_next/static/a.js", "/icon.svg", "/sw.js", "/manifest.webmanifest", "/icons/icon-192.png"]) {
      expect(runs(url), url).toBe(false);
    }
  });
});

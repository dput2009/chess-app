// Service worker Bidak: hanya untuk notifikasi. Sengaja tanpa cache dan tanpa handler fetch,
// supaya versi aplikasi yang baru selalu langsung terpakai.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Safari mencabut izin bila push diterima tanpa menampilkan notifikasi, jadi di sana selalu ditampilkan.
const MUST_SHOW = /iPhone|iPad|iPod/.test(self.navigator.userAgent) || (/Safari/.test(self.navigator.userAgent) && !/Chrom|Edg/.test(self.navigator.userAgent));

/** Hanya alamat di aplikasi ini. */
function targetOf(url) {
  const t = new URL(typeof url === "string" ? url : "/", self.location.origin);
  return t.origin === self.location.origin ? t : new URL("/", self.location.origin);
}

self.addEventListener("push", (event) => {
  let m = {};
  try {
    m = event.data ? event.data.json() : {};
  } catch {
    /* isi tidak terbaca: tetap tampilkan pesan umum */
  }
  const target = targetOf(m.url);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Pemain sedang melihat halaman tujuannya (atau room yang akan berpindah ke papan): tidak perlu diganggu.
      const watching = windows.some((c) => {
        if (c.visibilityState !== "visible" || !c.focused) return false;
        const here = new URL(c.url).pathname;
        return target.pathname !== "/" && (here === target.pathname || (target.pathname.startsWith("/game/") && here.startsWith("/match/")));
      });
      if (watching && !MUST_SHOW) return;
      await self.registration.showNotification(m.title || "Bidak", {
        body: m.body || "Ada kabar baru di Bidak.",
        icon: "/icons/icon-192.png",
        badge: "/icons/badge-96.png",
        tag: m.tag || "bidak",
        renotify: true,
        lang: "id",
        vibrate: [120, 60, 120],
        data: { url: target.pathname + target.search },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = targetOf(event.notification.data && event.notification.data.url);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const same = windows.find((c) => new URL(c.url).pathname === target.pathname);
      if (same) return same.focus();
      // jangan memindahkan jendela yang sedang membuka papan game
      const any = windows.find((c) => !new URL(c.url).pathname.startsWith("/game/"));
      if (any) {
        try {
          const moved = await any.navigate(target.href);
          if (moved) return moved.focus();
        } catch {
          /* jendela belum dikendalikan service worker ini → buka baru */
        }
      }
      return self.clients.openWindow(target.href);
    })(),
  );
});

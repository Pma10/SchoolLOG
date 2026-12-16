const SHELL = "shell-v1";

// 첫 화면과 그 화면이 쓰는 JS·CSS를 저장하고, 옛 빌드의 파일은 지운다
async function saveShell(res) {
  const cache = await caches.open(SHELL);
  const html = await res.clone().text();
  await cache.put("/", res);
  await cache.addAll(html.match(/\/assets\/[^"']+/g) ?? []);
  for (const req of await cache.keys()) {
    const path = new URL(req.url).pathname;
    if (path !== "/" && !html.includes(path)) await cache.delete(req);
  }
}

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(fetch("/").then((res) => (res.ok ? saveShell(res) : undefined)));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // API 응답은 앱이 직접 저장한다
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  if (e.request.mode === "navigate") {
    // 온라인이면 항상 최신 화면, 끊겼으면 저장해 둔 화면
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res.ok) e.waitUntil(saveShell(res.clone()));
          return res;
        })
        .catch(() => caches.match("/")),
    );
  } else if (url.pathname.startsWith("/assets/")) {
    // 파일 이름에 해시가 있어 내용이 바뀌지 않는다
    e.respondWith(caches.match(e.request, { ignoreVary: true }).then((hit) => hit ?? fetch(e.request)));
  }
});

self.addEventListener("push", (e) => {
  const d = e.data ? e.data.json() : {};
  e.waitUntil(
    self.registration.showNotification(d.title || "SchoolLOG", {
      body: d.body || "",
      icon: "/icon-192.png",
      data: { url: d.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data?.url || "/";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const w = list[0];
      if (w) return w.navigate(url).then(() => w.focus());
      return self.clients.openWindow(url);
    }),
  );
});

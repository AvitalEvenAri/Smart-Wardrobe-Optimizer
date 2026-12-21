// Only handle navigation to the login shell. No Cache Storage, API interception
// or offline mutation queue. HTTP errors must reach the application unchanged.
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.mode !== "navigate" ||
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname !== "/"
  )
    return;
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(
          `<!doctype html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Forma · Offline</title>
<style>body{font:17px/1.6 system-ui;background:#fcf6f4;color:#482439;display:grid;min-height:90vh;place-items:center;margin:0}main{text-align:center;max-width:24rem;padding:1.5rem}a{display:inline-block;padding:.8rem 2rem;background:#592539;color:white;border-radius:3rem;text-decoration:none}</style></head>
<body><main><h1>Forma</h1><h2>אין חיבור לארון</h2><p>כדי לפתוח את הארון הפרטי יש להתחבר לאינטרנט ולנסות שוב.</p><p lang="en" dir="ltr">Reconnect to open your private closet.</p><a href="/">ניסיון נוסף · Retry</a></main></body></html>`,
          {
            status: 503,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
              "Content-Security-Policy":
                "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
            },
          },
        ),
    ),
  );
});

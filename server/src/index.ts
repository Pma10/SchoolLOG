import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { OAuth2Client } from "google-auth-library";
import { buildApp } from "./app";
import { loadConfig } from "./config";
import { createPool, migrate } from "./db";
import { makeMailer } from "./mail";
import { makeNeisFetcher } from "./neis/client";
import { startScheduler } from "./push/scheduler";
import { makeSender } from "./push/send";
import { makeWeather } from "./weather/open-meteo";

// 먼 서버(Open-Meteo)는 Node 기본값(주소당 0.25초) 안에 연결되지 않아 늘린다
setDefaultAutoSelectFamilyAttemptTimeout(2000);

const config = loadConfig();
const db = createPool(config.DATABASE_URL);
await migrate(db);

const neis = makeNeisFetcher(config.NEIS_KEY);
const weather = makeWeather();
const google = new OAuth2Client();

const app = buildApp({
  db,
  neis,
  verifyGoogle: async (credential) => {
    const ticket = await google.verifyIdToken({ idToken: credential, audience: config.GOOGLE_CLIENT_ID });
    const p = ticket.getPayload();
    if (!p?.sub || !p.email) throw new Error("invalid google token");
    return { sub: p.sub, email: p.email };
  },
  secureCookie: config.NODE_ENV === "production",
  sendMail: makeMailer(config.RESEND_API_KEY, config.MAIL_FROM, config.NODE_ENV === "production"),
  vapidPublicKey: config.VAPID_PUBLIC_KEY,
  weather,
  ...(config.NODE_ENV === "production" ? { webDist: config.WEB_DIST } : {}),
});

// 운영: 빌드된 웹(PWA)을 같이 서빙하고, 그 외 경로는 index.html로 (SPA)
if (config.NODE_ENV === "production") {
  app.use("/*", serveStatic({ root: config.WEB_DIST }));
  app.get("*", serveStatic({ path: `${config.WEB_DIST}/index.html` }));
}

if (config.VAPID_PUBLIC_KEY && config.VAPID_PRIVATE_KEY) {
  const send = makeSender({
    subject: config.VAPID_SUBJECT,
    publicKey: config.VAPID_PUBLIC_KEY,
    privateKey: config.VAPID_PRIVATE_KEY,
  });
  startScheduler({ db, neis, send, weather });
} else {
  console.warn("VAPID 키가 없어 푸시 알림이 꺼져 있어요 (npx tsx server/scripts/vapid.ts)");
}
if (!config.NEIS_KEY) console.warn("NEIS_KEY가 없어 급식·시간표·학교 검색이 동작하지 않아요");

if (!config.RESEND_API_KEY) console.warn("RESEND_API_KEY가 없어요. 인증번호는 개발에서는 이 화면에 출력되고, 운영에서는 가입이 안 돼요");

serve({ fetch: app.fetch, port: config.PORT }, (i) => console.log(`listening on :${i.port}`));

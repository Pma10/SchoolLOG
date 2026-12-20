import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { ZodError } from "zod";
import type { Pool } from "./db";
import { NeisError } from "./neis/client";
import type { SendMail } from "./mail";
import type { NeisFetcher } from "./neis/types";
import { accountRoutes } from "./routes/account";
import { authRoutes } from "./routes/auth";
import { eventRoutes } from "./routes/events";
import { lookupRoutes } from "./routes/lookup";
import { meRoutes } from "./routes/me";
import { pushRoutes } from "./routes/push";
import { publicPageRoutes } from "./routes/public-page";
import { publicRoutes } from "./routes/public";
import { schoolRoutes } from "./routes/school";
import { weatherRoutes } from "./routes/weather";
import { calendarRoutes } from "./routes/calendar";
import type { WeatherApi } from "./weather/open-meteo";

export type AppDeps = {
  db: Pool;
  neis: NeisFetcher;
  verifyGoogle: (credential: string) => Promise<{ sub: string; email: string }>;
  secureCookie: boolean;
  sendMail: SendMail;
  googleLogin?: boolean; // 지금은 꺼 둔다
  vapidPublicKey: string;
  weather: WeatherApi;
  webDist?: string; // 빌드된 웹 폴더. 있으면 공개 페이지에 동적 미리보기 메타를 넣는다
};

export function buildApp(deps: AppDeps): Hono {
  const app = new Hono();

  app.onError((e, c) => {
    if (e instanceof SyntaxError) return c.json({ error: "잘못된 요청이에요" }, 400);
    if (e instanceof ZodError) return c.json({ error: e.issues[0]?.message ?? "잘못된 요청이에요" }, 400);
    if (e instanceof NeisError) {
      console.error(e.message);
      return c.json({ error: "학교 정보를 불러오지 못했어요. 잠시 후 다시 시도해주세요" }, 502);
    }
    console.error(e);
    return c.json({ error: "서버 오류가 발생했어요" }, 500);
  });

  app.use("*", secureHeaders());
  app.use("/api/*", bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.json({ error: "요청이 너무 커요" }, 413) }));

  // 쿠키가 SameSite=Lax라도 다른 사이트의 폼 POST가 응답으로 쿠키를 덮어쓸 수 있다. 브라우저가 보내는 Sec-Fetch-Site로 막는다.
  app.use("/api/*", async (c, next) => {
    const site = c.req.header("sec-fetch-site");
    const safe = c.req.method === "GET" || c.req.method === "HEAD";
    if (!safe && site && site !== "same-origin" && site !== "none") {
      return c.json({ error: "허용되지 않는 요청이에요" }, 403);
    }
    await next();
  });

  app.get("/api/health", (c) => c.json({ ok: true }));
  app.route("/api", schoolRoutes(deps));
  app.route("/api", publicRoutes(deps));
  app.route("/api", meRoutes(deps));
  app.route("/api", accountRoutes(deps));
  if (deps.googleLogin) app.route("/api", authRoutes(deps));
  app.route("/api", eventRoutes(deps));
  app.route("/api", lookupRoutes(deps));
  app.route("/api", pushRoutes(deps));
  app.route("/api", weatherRoutes(deps));
  app.route("/api", calendarRoutes(deps));
  app.all("/api/*", (c) => c.json({ error: "없는 주소예요" }, 404));
  if (deps.webDist) app.route("/", publicPageRoutes(deps));
  return app;
}

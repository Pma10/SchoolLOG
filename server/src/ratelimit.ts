import type { MiddlewareHandler } from "hono";

/** IP별 고정 윈도우 제한. shortcut: 메모리·서버 1대 기준, X-Forwarded-For를 그대로 믿는다(프록시 뒤 배포 가정). 여러 대면 공유 저장소로. */
export function rateLimit(max: number, windowMs: number): MiddlewareHandler {
  const hits = new Map<string, { n: number; reset: number }>();
  return async (c, next) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    let h = hits.get(ip);
    if (!h || h.reset <= now) hits.set(ip, (h = { n: 0, reset: now + windowMs }));
    if (++h.n > max) return c.json({ error: "요청이 너무 많아요. 잠시 후 다시 시도해주세요" }, 429);
    await next();
  };
}

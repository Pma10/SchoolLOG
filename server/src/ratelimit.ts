import type { MiddlewareHandler } from "hono";

/** IP별 고정 윈도우 제한. shortcut: 메모리·서버 1대 기준, 프록시가 준 IP 헤더를 믿는다(Cloudflare Tunnel로만 들어오는 배포 가정). 다른 프록시를 쓰면 CF-Connecting-IP를 지우게 하고, 여러 대면 공유 저장소로. */
export function rateLimit(max: number, windowMs: number): MiddlewareHandler {
  const hits = new Map<string, { n: number; reset: number }>();
  return async (c, next) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    // X-Forwarded-For의 앞쪽 값은 접속자가 지어낼 수 있어, Cloudflare가 덮어쓰는 헤더를 먼저 본다
    const ip = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    let h = hits.get(ip);
    if (!h || h.reset <= now) hits.set(ip, (h = { n: 0, reset: now + windowMs }));
    if (++h.n > max) return c.json({ error: "요청이 너무 많아요. 잠시 후 다시 시도해주세요" }, 429);
    await next();
  };
}

import type { MiddlewareHandler } from "hono";

/** 키마다 고정 윈도우 안의 횟수를 센다. shortcut: 메모리·서버 1대 기준, 여러 대면 공유 저장소로. */
export function makeCounter(windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return {
    add(key: string): number {
      const now = Date.now();
      if (hits.size > 5000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
      let h = hits.get(key);
      if (!h || h.reset <= now) hits.set(key, (h = { n: 0, reset: now + windowMs }));
      return ++h.n;
    },
    clear: (key: string) => void hits.delete(key),
  };
}

/** IPv6는 한 사람이 앞 64비트 안에서 주소를 마음껏 바꿀 수 있어 그 단위로 센다. */
function ipKey(ip: string): string {
  if (!ip.includes(":")) return ip;
  if (ip.includes(".")) return ip.slice(ip.lastIndexOf(":") + 1); // ::ffff:1.2.3.4
  const [head = "", tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? [] : Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0");
  return [...left, ...zeros, ...right].slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}

/** IP별 제한. 프록시가 준 IP 헤더를 믿는다(Cloudflare Tunnel로만 들어오는 배포 가정). 다른 프록시를 쓰면 CF-Connecting-IP를 지우게 할 것. */
export function rateLimit(max: number, windowMs: number): MiddlewareHandler {
  const counter = makeCounter(windowMs);
  return async (c, next) => {
    // X-Forwarded-For의 앞쪽 값은 접속자가 지어낼 수 있어, Cloudflare가 덮어쓰는 헤더를 먼저 본다
    const ip = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (counter.add(ipKey(ip)) > max) return c.json({ error: "요청이 너무 많아요. 잠시 후 다시 시도해주세요" }, 429);
    await next();
  };
}

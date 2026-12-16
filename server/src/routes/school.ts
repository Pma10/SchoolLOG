import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app";
import { TTL, cached } from "../neis/cache";
import { rateLimit } from "../ratelimit";

export function schoolRoutes({ db, neis }: AppDeps) {
  const r = new Hono();

  // 로그인 없이 우리 나이스 키를 쓰는 공개 경로라 IP당 횟수를 제한한다. 학교 한 곳이 같은 IP를 쓸 수 있어 넉넉하게.
  r.get("/schools", rateLimit(120, 60_000), async (c) => {
    const { q } = z
      .object({ q: z.string().trim().min(2, "검색어는 2자 이상이에요").max(30, "검색어는 30자 이하예요") })
      .parse(c.req.query());
    const rows = await cached(db, `schools:${q}`, TTL.school, () => neis("schoolInfo", { SCHUL_NM: q }));
    return c.json(
      rows.map((s) => ({
        office: s.ATPT_OFCDC_SC_CODE,
        code: s.SD_SCHUL_CODE,
        name: s.SCHUL_NM,
        kind: s.SCHUL_KND_SC_NM,
        address: s.ORG_RDNMA,
      })),
    );
  });

  return r;
}

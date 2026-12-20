import { Hono } from "hono";
import type { AppDeps } from "../app";
import { getPublicToday, publicParams } from "../public-today";
import { rateLimit } from "../ratelimit";
import { dateStr } from "./range";

const query = publicParams.extend({ date: dateStr.optional() });

export function publicRoutes(deps: AppDeps) {
  const r = new Hono();

  // 로그인 없이 여는 오늘 페이지. 개인 일정·계정 정보 없이 학교 공개 정보만 돌려준다
  r.get("/public/today", rateLimit(60, 60_000), async (c) => {
    const data = await getPublicToday(deps, query.parse(c.req.query()));
    return data ? c.json(data) : c.json({ error: "학교를 찾을 수 없어요" }, 404);
  });

  return r;
}

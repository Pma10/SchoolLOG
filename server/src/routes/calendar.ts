import { randomBytes } from "node:crypto";
import { Hono } from "hono";
import type { AppDeps } from "../app";
import { toIcs } from "../domain/ics";
import { requireOwner, type Env } from "../owner";

export function calendarRoutes(deps: AppDeps) {
  const { db } = deps;
  const r = new Hono<Env>();
  r.use("/calendar/*", requireOwner(deps));

  r.get("/calendar/link", async (c) => {
    const { rows } = await db.query("select cal_token from owners where id = $1", [c.get("owner").id]);
    return c.json({ token: rows[0].cal_token });
  });

  // 만들기와 새로 바꾸기가 같다: 이전 링크는 바로 끊긴다
  r.post("/calendar/link", async (c) => {
    const token = randomBytes(24).toString("base64url");
    await db.query("update owners set cal_token = $2 where id = $1", [c.get("owner").id, token]);
    return c.json({ token });
  });

  // 캘린더 앱은 쿠키 없이 가져가므로 주소 속 비밀값이 곧 권한이다
  r.get("/feed/:file", async (c) => {
    const token = /^([\w-]+)\.ics$/.exec(c.req.param("file"))?.[1];
    const owner = token ? (await db.query("select id from owners where cal_token = $1", [token])).rows[0] : undefined;
    if (!owner) return c.json({ error: "없는 구독 링크예요" }, 404);
    const { rows } = await db.query(
      `select id, date, kind, subject, title, memo, created_at as "createdAt" from events where owner_id = $1 order by date`,
      [owner.id],
    );
    return c.body(toIcs(rows), 200, { "content-type": "text/calendar; charset=utf-8", "cache-control": "private, no-cache" });
  });

  return r;
}

import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app";
import { requireOwner, rowToOwner, startSession, type Env } from "../owner";

// shortcut: Google 로그인은 꺼 둔 상태(deps.googleLogin). 다시 켜기 전에 아이디 계정과 합치는 규칙을 정해야 한다 —
// 지금 코드는 현재 계정을 지우고 Google 계정으로 옮긴다
export function authRoutes(deps: AppDeps) {
  const r = new Hono<Env>();

  r.post("/auth/google", requireOwner(deps), async (c) => {
    const { credential } = z.object({ credential: z.string().min(1) }).parse(await c.req.json());
    let profile: { sub: string; email: string };
    try {
      profile = await deps.verifyGoogle(credential);
    } catch {
      return c.json({ error: "구글 로그인에 실패했어요" }, 401);
    }

    const current = c.get("owner").id;
    const client = await deps.db.connect();
    try {
      await client.query("begin");
      const found = await client.query("select id from owners where google_sub = $1", [profile.sub]);
      let id = current;
      if (!found.rows[0]) {
        await client.query("update owners set google_sub = $2, email = $3 where id = $1", [
          current, profile.sub, profile.email,
        ]);
      } else if (found.rows[0].id !== current) {
        id = found.rows[0].id;
        await client.query("update events set owner_id = $2 where owner_id = $1", [current, id]);
        await client.query("update push_subs set owner_id = $2 where owner_id = $1", [current, id]);
        await client.query(
          `insert into timetable_overrides(owner_id, weekday, period, subject)
           select $2, weekday, period, subject from timetable_overrides where owner_id = $1
           on conflict do nothing`,
          [current, id],
        );
        const gone = await client.query("delete from owners where id = $1 returning cal_token, teachers", [current]);
        // 캘린더에 이미 등록한 구독 링크가 끊기지 않게, 합쳐지는 계정에 없으면 넘겨준다
        await client.query("update owners set cal_token = coalesce(cal_token, $2), teachers = $3::jsonb || teachers where id = $1", [
          id, gone.rows[0]?.cal_token ?? null, JSON.stringify(gone.rows[0]?.teachers ?? {}),
        ]);
      }
      const { rows } = await client.query("select * from owners where id = $1", [id]);
      await client.query("commit");
      await startSession(c, deps, id);
      return c.json(rowToOwner(rows[0]));
    } catch (e) {
      await client.query("rollback");
      throw e;
    } finally {
      client.release();
    }
  });

  return r;
}

import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app";
import { endSession, rowToOwner, startSession } from "../owner";
import { hashPassword, verifyPassword } from "../password";
import { rateLimit } from "../ratelimit";

const username = z.string().trim().toLowerCase();
const signupSchema = z.object({
  username: username.pipe(z.string().regex(/^[a-z0-9_]{4,20}$/, "아이디는 영문 소문자·숫자·_ 4~20자예요")),
  password: z.string().min(8, "비밀번호는 8자 이상이에요").max(128, "비밀번호는 128자까지예요"),
});
const loginSchema = z.object({ username, password: z.string().max(128) });

export function accountRoutes(deps: AppDeps) {
  const { db } = deps;
  const r = new Hono();

  // 무차별 대입을 늦춘다
  r.post("/signup", rateLimit(10, 60_000), async (c) => {
    const body = signupSchema.parse(await c.req.json());
    const { rows } = await db.query(
      "insert into owners(username, password_hash) values ($1,$2) on conflict (username) do nothing returning *",
      [body.username, await hashPassword(body.password)],
    );
    if (!rows[0]) return c.json({ error: "이미 쓰는 아이디예요" }, 409);
    await startSession(c, deps, rows[0].id);
    return c.json(rowToOwner(rows[0]));
  });

  r.post("/login", rateLimit(10, 60_000), async (c) => {
    const body = loginSchema.parse(await c.req.json());
    const { rows } = await db.query("select * from owners where username = $1", [body.username]);
    // 어느 쪽이 틀렸는지는 알려주지 않는다
    if (!rows[0] || !(await verifyPassword(body.password, rows[0].password_hash))) {
      return c.json({ error: "아이디 또는 비밀번호가 맞지 않아요" }, 401);
    }
    await startSession(c, deps, rows[0].id);
    return c.json(rowToOwner(rows[0]));
  });

  r.post("/logout", async (c) => {
    await endSession(c, deps);
    return c.json({ ok: true });
  });

  return r;
}

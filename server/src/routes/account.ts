import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app";
import { checkCode, sendCode, sendResetCode } from "../email-code";
import { endSession, requireOwner, rowToOwner, startSession } from "../owner";
import { hashPassword, verifyPassword } from "../password";
import { makeCounter, rateLimit } from "../ratelimit";

const username = z.string().trim().toLowerCase();
const email = z.string().trim().toLowerCase().pipe(z.string().email("이메일 주소를 확인해 주세요").max(254));
const password = z.string().min(8, "비밀번호는 8자 이상이에요").max(128, "비밀번호는 128자까지예요");
const code = z.string().trim().regex(/^\d{6}$/, "인증번호 6자리를 입력해 주세요");
const signupSchema = z.object({
  email,
  code,
  username: username.pipe(z.string().regex(/^[a-z0-9_]{4,20}$/, "아이디는 영문 소문자·숫자·_ 4~20자예요")),
  password,
});
const loginSchema = z.object({ username: username.pipe(z.string().max(20, "아이디 또는 비밀번호가 맞지 않아요")), password: z.string().max(128) });
const LOGIN_TRIES = 10;

export function accountRoutes(deps: AppDeps) {
  const { db } = deps;
  const r = new Hono();
  // 접속 주소를 바꿔 가며 한 계정의 비밀번호를 찍는 것을 막는다
  const failures = makeCounter(15 * 60_000);
  const changeFailures = makeCounter(15 * 60_000);

  r.post("/email/code", rateLimit(10, 60_000), rateLimit(60, 3_600_000), async (c) => {
    const body = z.object({ email }).parse(await c.req.json());
    const result = await sendCode(db, deps.sendMail, body.email);
    if (result === "too-soon") return c.json({ error: "잠시 후 다시 요청해 주세요" }, 429);
    if (result === "failed") return c.json({ error: "메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요" }, 502);
    return c.json({ ok: true });
  });

  // 무차별 대입을 늦춘다
  r.post("/signup", rateLimit(10, 60_000), async (c) => {
    const body = signupSchema.parse(await c.req.json());
    const taken = () => c.json({ error: "이미 쓰는 아이디예요" }, 409);
    // 아이디가 겹치는 경우에는 인증번호를 쓰지 않는다
    if ((await db.query("select 1 from owners where username = $1", [body.username])).rowCount) return taken();
    if (!(await checkCode(db, body.email, body.code))) return c.json({ error: "인증번호가 틀렸거나 만료됐어요" }, 400);
    const { rows } = await db.query(
      "insert into owners(username, password_hash, email) values ($1,$2,$3) on conflict do nothing returning *",
      [body.username, await hashPassword(body.password), body.email],
    );
    if (!rows[0]) return taken();
    await db.query("delete from email_codes where email = $1", [body.email]);
    await startSession(c, deps, rows[0].id);
    return c.json(rowToOwner(rows[0]));
  });

  r.post("/login", rateLimit(10, 60_000), async (c) => {
    const body = loginSchema.parse(await c.req.json());
    // 확인하기 전에 세야 동시에 보낸 요청도 걸린다. 성공하면 지운다
    if (failures.add(body.username) > LOGIN_TRIES) return c.json({ error: "로그인 시도가 너무 많아요. 15분 뒤에 다시 해 주세요" }, 429);
    const { rows } = await db.query("select * from owners where username = $1", [body.username]);
    // 어느 쪽이 틀렸는지는 알려주지 않는다
    if (!rows[0] || !(await verifyPassword(body.password, rows[0].password_hash))) {
      return c.json({ error: "아이디 또는 비밀번호가 맞지 않아요" }, 401);
    }
    failures.clear(body.username);
    await startSession(c, deps, rows[0].id);
    return c.json(rowToOwner(rows[0]));
  });

  r.post("/logout", async (c) => {
    await endSession(c, deps);
    return c.json({ ok: true });
  });

  r.post("/password/code", rateLimit(10, 60_000), rateLimit(60, 3_600_000), async (c) => {
    const body = z.object({ email }).parse(await c.req.json());
    const result = await sendResetCode(db, deps.sendMail, body.email);
    if (result === "too-soon") return c.json({ error: "잠시 후 다시 요청해 주세요" }, 429);
    if (result === "failed") return c.json({ error: "메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요" }, 502);
    return c.json({ ok: true });
  });

  r.post("/password/reset", rateLimit(10, 60_000), async (c) => {
    const body = z.object({ email, code, password }).parse(await c.req.json());
    if (!(await checkCode(db, body.email, body.code, "reset"))) return c.json({ error: "인증번호가 틀렸거나 만료됐어요" }, 400);
    const { rows } = await db.query(
      "update owners set password_hash = $2 where email = $1 and username is not null returning *",
      [body.email, await hashPassword(body.password)],
    );
    if (!rows[0]) return c.json({ error: "인증번호가 틀렸거나 만료됐어요" }, 400);
    await db.query("delete from email_codes where email = $1 and purpose = 'reset'", [body.email]);
    // 이전 비밀번호로 열어 둔 세션은 모두 끊는다
    await db.query("delete from sessions where owner_id = $1", [rows[0].id]);
    await startSession(c, deps, rows[0].id);
    return c.json(rowToOwner(rows[0]));
  });

  r.post("/password/change", requireOwner(deps), rateLimit(10, 60_000), async (c) => {
    const body = z.object({ current: z.string().max(128), password }).parse(await c.req.json());
    const owner = c.get("owner");
    if (changeFailures.add(owner.id) > LOGIN_TRIES) return c.json({ error: "시도가 너무 많아요. 15분 뒤에 다시 해 주세요" }, 429);
    const { rows } = await db.query("select password_hash from owners where id = $1", [owner.id]);
    // 401을 돌려주면 화면이 로그아웃되므로 400으로 거절한다
    if (!rows[0]?.password_hash || !(await verifyPassword(body.current, rows[0].password_hash))) {
      return c.json({ error: "현재 비밀번호가 맞지 않아요" }, 400);
    }
    changeFailures.clear(owner.id);
    await db.query("update owners set password_hash = $2 where id = $1", [owner.id, await hashPassword(body.password)]);
    await db.query("delete from sessions where owner_id = $1", [owner.id]);
    await startSession(c, deps, owner.id);
    return c.json({ ok: true });
  });

  return r;
}

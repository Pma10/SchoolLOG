import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { client, lastCode, mailbox, signup, testDeps } from "./helpers";

async function setup() {
  const deps = await testDeps();
  return { deps, app: buildApp(deps) };
}
const post = (c: ReturnType<typeof client>, path: string, json?: unknown) => c.req(path, { method: "POST", json });
/** 인증번호를 받아 함께 담는다 */
const verified = async (c: ReturnType<typeof client>, username: string, password: string) => {
  const email = `${username.toLowerCase()}@test.kr`;
  await post(c, "/api/email/code", { email });
  return post(c, "/api/signup", { username, password, email, code: lastCode(email) });
};

describe("가입", () => {
  it("계정을 만들면 바로 로그인되고, 비밀번호와 세션 토큰은 원문으로 저장하지 않는다", async () => {
    const { app, deps } = await setup();
    const c = client(app);
    const res = await verified(c, "Minji_01", "correct horse");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ username: "minji_01", school: null });
    expect(JSON.stringify(res.body)).not.toMatch(/password|horse/i);
    expect((await c.req("/api/me")).body.username).toBe("minji_01");

    const owner = (await deps.db.query("select password_hash from owners")).rows[0];
    expect(owner.password_hash).not.toContain("horse");
    const token = c.cookie.slice("sid=".length);
    expect((await deps.db.query("select token_hash from sessions")).rows[0].token_hash).not.toBe(token);
  });

  it("쿠키는 httpOnly", async () => {
    const { app } = await setup();
    await signup(client(app), "cookie");
    const res = await app.request("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "cookie", password: "password1" }),
    });
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly/i);
  });

  it("아이디·비밀번호 규칙에 어긋나면 400, 같은 아이디는 대소문자와 상관없이 409", async () => {
    const { app } = await setup();
    const c = client(app);
    for (const bad of [
      { username: "abc", password: "password1" },
      { username: "한글아이디", password: "password1" },
      { username: "has space", password: "password1" },
      { username: "shortpw", password: "1234567" },
      { username: "longpw", password: "x".repeat(129) },
    ]) {
      expect((await post(c, "/api/signup", { ...bad, email: "r@test.kr", code: "000000" })).status, JSON.stringify(bad.username)).toBe(400);
    }
    expect((await verified(c, "dup_user", "password1")).status).toBe(200);
    expect((await post(client(app), "/api/signup", { username: "DUP_user", password: "password2", email: "other@test.kr", code: "000000" })).status).toBe(409);
  });
});

describe("로그인·로그아웃", () => {
  it("맞는 비밀번호만 통과하고, 틀린 비밀번호와 없는 아이디는 같은 말로 거절한다", async () => {
    const { app } = await setup();
    await signup(client(app), "member");
    const c = client(app);
    const wrong = await post(c, "/api/login", { username: "member", password: "password2" });
    const unknown = await post(c, "/api/login", { username: "nobody", password: "password1" });
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(wrong.body.error).toBe(unknown.body.error);
    expect(c.cookie).toBe("");

    const ok = await post(c, "/api/login", { username: "Member", password: "password1" });
    expect(ok.body.username).toBe("member");
    expect((await c.req("/api/me")).status).toBe(200);
  });

  it("로그아웃하면 그 쿠키는 더 이상 쓸 수 없고, 다른 기기의 로그인은 남는다", async () => {
    const { app } = await setup();
    const phone = client(app);
    const laptop = client(app);
    await signup(phone, "twodev");
    await post(laptop, "/api/login", { username: "twodev", password: "password1" });
    const old = phone.cookie;

    expect((await post(phone, "/api/logout")).status).toBe(200);
    expect(phone.cookie).toBe("sid=");
    phone.cookie = old;
    expect((await phone.req("/api/me")).status).toBe(401);
    expect((await laptop.req("/api/me")).status).toBe(200);
  });

  it("기한이 지난 세션은 거절한다", async () => {
    const { app, deps } = await setup();
    const c = client(app);
    await signup(c);
    await deps.db.query("update sessions set expires_at = now() - interval '1 second'");
    expect((await c.req("/api/me")).status).toBe(401);
  });

  it("같은 곳에서 1분에 10번을 넘게 시도하면 막는다", async () => {
    const { app } = await setup();
    const c = client(app);
    for (let i = 0; i < 10; i++) expect((await post(c, "/api/login", { username: "nobody", password: "password1" })).status).toBe(401);
    expect((await post(c, "/api/login", { username: "nobody", password: "password1" })).status).toBe(429);
  });
});

describe("비밀번호 재설정", () => {
  it("가입한 이메일로 받은 번호를 넣어야 새 비밀번호로 바뀌고, 이전 세션은 끊긴다", async () => {
    const { app } = await setup();
    const phone = client(app);
    const laptop = client(app);
    await verified(phone, "forgot", "password1");
    await post(laptop, "/api/login", { username: "forgot", password: "password1" });
    mailbox.clear();

    expect((await post(client(app), "/api/password/code", { email: "forgot@test.kr" })).status).toBe(200);
    const code = lastCode("forgot@test.kr");
    const wrong = code === "000000" ? "000001" : "000000";
    expect((await post(client(app), "/api/password/reset", { email: "forgot@test.kr", code: wrong, password: "password2" })).status).toBe(400);

    const me = client(app);
    const res = await post(me, "/api/password/reset", { email: "forgot@test.kr", code, password: "password2" });
    expect(res.status).toBe(200);
    expect(res.body.username).toBe("forgot");
    expect((await me.req("/api/me")).status).toBe(200); // 바로 로그인된다

    // 번호는 한 번만 쓴다
    expect((await post(client(app), "/api/password/reset", { email: "forgot@test.kr", code, password: "password3" })).status).toBe(400);
    // 이전 비밀번호와 세션은 못 쓴다
    expect((await post(client(app), "/api/login", { username: "forgot", password: "password1" })).status).toBe(401);
    expect((await phone.req("/api/me")).status).toBe(401);
    expect((await laptop.req("/api/me")).status).toBe(401);
    expect((await post(client(app), "/api/login", { username: "forgot", password: "password2" })).status).toBe(200);
  });

  it("가입하지 않은 이메일도 응답은 같고 메일을 보내지 않는다", async () => {
    const { app } = await setup();
    const res = await post(client(app), "/api/password/code", { email: "nobody@test.kr" });
    expect(res.status).toBe(200);
    expect(mailbox.get("nobody@test.kr")).toBeUndefined();
  });

  it("재설정 번호는 가입에 쓸 수 없다", async () => {
    const { app } = await setup();
    await verified(client(app), "purpose", "password1");
    mailbox.clear();
    await post(client(app), "/api/password/code", { email: "purpose@test.kr" });
    const signupRes = await post(client(app), "/api/signup", { username: "another", password: "password1", email: "purpose@test.kr", code: lastCode("purpose@test.kr") });
    expect(signupRes.status).toBe(400);
  });
});

describe("비밀번호 변경", () => {
  it("현재 비밀번호가 맞아야 바꾸고, 바꾸면 다른 기기 세션은 끊긴다", async () => {
    const { app } = await setup();
    const phone = client(app);
    const laptop = client(app);
    await signup(phone, "changepw");
    await post(laptop, "/api/login", { username: "changepw", password: "password1" });

    const wrong = await post(phone, "/api/password/change", { current: "wrongpass", password: "password2" });
    expect(wrong.status).toBe(400); // 401이면 화면이 로그아웃된다
    expect((await phone.req("/api/me")).status).toBe(200);

    const ok = await post(phone, "/api/password/change", { current: "password1", password: "password2" });
    expect(ok.status).toBe(200);
    expect((await phone.req("/api/me")).status).toBe(200);
    expect((await laptop.req("/api/me")).status).toBe(401);
    expect((await post(client(app), "/api/login", { username: "changepw", password: "password1" })).status).toBe(401);
    expect((await post(client(app), "/api/login", { username: "changepw", password: "password2" })).status).toBe(200);
  });

  it("로그인하지 않으면 401, 새 비밀번호가 짧으면 400", async () => {
    const { app } = await setup();
    expect((await post(client(app), "/api/password/change", { current: "password1", password: "password2" })).status).toBe(401);
    const c = client(app);
    await signup(c, "shortpw2");
    expect((await post(c, "/api/password/change", { current: "password1", password: "short" })).status).toBe(400);
  });
});

describe("로그인 필수", () => {
  it("익명 세션은 없고, 데이터 경로는 로그인 없이 401", async () => {
    const { app } = await setup();
    const c = client(app);
    expect((await post(c, "/api/session")).status).toBe(404);
    for (const path of ["/api/me", "/api/events?from=2026-12-01&to=2026-12-31", "/api/meals?from=2026-12-01&to=2026-12-31", "/api/push/key", "/api/weather", "/api/calendar/link"]) {
      expect((await c.req(path)).status, path).toBe(401);
    }
  });

  it("Google 로그인은 꺼져 있다", async () => {
    const { app } = await setup();
    const c = client(app);
    await signup(c);
    expect((await post(c, "/api/auth/google", { credential: "x" })).status).toBe(404);
  });
});

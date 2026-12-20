import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { client, lastCode, mailbox, signup, testDeps } from "./helpers";

const post = (c: ReturnType<typeof client>, path: string, json: unknown) => c.req(path, { method: "POST", json });

async function setup() {
  const deps = await testDeps();
  const app = buildApp(deps);
  const c = client(app);
  await signup(c, "mailer");
  return { app, deps, c };
}

describe("이메일 변경", () => {
  it("새 이메일로 받은 번호를 넣어야 바뀌고, 번호는 한 번만 쓴다", async () => {
    const { app, c } = await setup();
    mailbox.clear();
    expect((await post(client(app), "/api/me/email/code", { email: "new@test.kr" })).status).toBe(401);
    expect((await post(c, "/api/me/email/code", { email: "New@Test.kr" })).status).toBe(200);
    const code = lastCode("new@test.kr");
    const wrong = code === "000000" ? "000001" : "000000";
    expect((await post(c, "/api/me/email", { email: "new@test.kr", code: wrong })).status).toBe(400);

    const res = await post(c, "/api/me/email", { email: "NEW@test.kr", code });
    expect(res.status).toBe(200);
    expect(res.body.email).toBe("new@test.kr");
    expect((await c.req("/api/me")).body.email).toBe("new@test.kr");
    expect((await post(c, "/api/me/email", { email: "new@test.kr", code })).status).toBe(400);
  });

  it("이미 쓰는 이메일과 지금 이메일은 거절하고 메일을 보내지 않는다", async () => {
    const { app, c } = await setup();
    await signup(client(app), "other");
    mailbox.clear();
    expect((await post(c, "/api/me/email/code", { email: "other@test.kr" })).status).toBe(409);
    expect((await post(c, "/api/me/email/code", { email: "mailer@test.kr" })).status).toBe(409);
    expect((await post(c, "/api/me/email/code", { email: "not-an-email" })).status).toBe(400);
    expect(mailbox.size).toBe(0);
  });

  it("가입 인증번호는 이메일 변경에 쓸 수 없다", async () => {
    const { c } = await setup();
    mailbox.clear();
    expect((await post(c, "/api/email/code", { email: "fresh@test.kr" })).status).toBe(200);
    const code = lastCode("fresh@test.kr");
    expect((await post(c, "/api/me/email", { email: "fresh@test.kr", code })).status).toBe(400);
  });
});

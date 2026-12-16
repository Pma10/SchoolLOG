import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import webpush from "web-push";
import { buildApp } from "../src/app";
import { makeSender } from "../src/push/send";
import { rateLimit } from "../src/ratelimit";
import { client, mailbox, signup, testDeps } from "./helpers";

async function setup() {
  const deps = await testDeps();
  const app = buildApp(deps);
  return { deps, app, c: client(app) };
}
const from = (app: Hono, ip: string, path: string, json: unknown) =>
  app.request(path, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip }, body: JSON.stringify(json) });

describe("인증 메일 발송 상한", () => {
  it("한 주소에는 시간당 5통까지, 한 시간이 지나면 다시 보낸다", async () => {
    const { app, deps } = await setup();
    const send = async (i: number) => {
      const res = await from(app, `203.0.113.${i}`, "/api/email/code", { email: "victim@test.kr" });
      await deps.db.query("update email_codes set sent_at = sent_at - interval '61 seconds'");
      return res.status;
    };
    for (let i = 0; i < 5; i++) expect(await send(i)).toBe(200);
    expect(await send(5)).toBe(429);
    expect(mailbox.get("victim@test.kr")).toHaveLength(5);

    await deps.db.query("update mail_log set sent_at = sent_at - interval '61 minutes'");
    expect(await send(6)).toBe(200);
  });

  it("전체로는 다시 보내기를 포함해 시간당 200통까지", async () => {
    const { app, deps } = await setup();
    await deps.db.query("insert into mail_log(email) select 'a' || (g % 50) || '@test.kr' from generate_series(1, 200) g");
    expect((await from(app, "203.0.113.1", "/api/email/code", { email: "new@test.kr" })).status).toBe(429);
    expect(mailbox.size).toBe(0);
  });
});

describe("요청 횟수 제한", () => {
  it("IPv6는 앞 64비트가 같으면 한 사람으로 센다", async () => {
    const app = new Hono().get("/", rateLimit(1, 60_000), (c) => c.text("ok"));
    const hit = async (ip: string) => (await app.request("/", { headers: { "cf-connecting-ip": ip } })).status;
    expect(await hit("2001:db8:1:2::1")).toBe(200);
    expect(await hit("2001:0db8:0001:0002:ffff:ffff:ffff:ffff")).toBe(429);
    expect(await hit("2001:db8:1:3::1")).toBe(200);
    expect(await hit("::ffff:198.51.100.1")).toBe(200);
    expect(await hit("::ffff:198.51.100.2")).toBe(200);
  });

  it("같은 아이디에 비밀번호를 10번 틀리면 접속 주소를 바꿔도 막는다. 성공하면 다시 센다", async () => {
    const { app } = await setup();
    await signup(client(app), "target");
    await signup(client(app), "bystander");
    let n = 0;
    const login = async (username: string, password: string) =>
      (await from(app, `198.51.100.${++n}`, "/api/login", { username, password })).status;

    for (let i = 0; i < 9; i++) expect(await login("target", "wrong-pass")).toBe(401);
    expect(await login("target", "password1")).toBe(200); // 성공하면 횟수가 지워진다
    for (let i = 0; i < 10; i++) expect(await login("TARGET", "wrong-pass")).toBe(401);
    expect(await login("target", "password1")).toBe(429);
    expect(await login("bystander", "password1")).toBe(200);
  }, 30_000);
});

describe("알림 받을 주소", () => {
  const keys = { p256dh: "k", auth: "a" };
  const put = (c: ReturnType<typeof client>, endpoint: string) => c.req("/api/push", { method: "PUT", json: { endpoint, keys } });

  it("알려진 알림 서비스의 https 주소만 받는다", async () => {
    const { c } = await setup();
    await signup(c);
    for (const ok of [
      "https://fcm.googleapis.com/fcm/send/a",
      "https://web.push.apple.com/b",
      "https://updates.push.services.mozilla.com/wpush/v2/c",
      "https://wns2-par02p.notify.windows.com/w/?token=d",
    ]) expect((await put(c, ok)).status, ok).toBe(200);
    for (const bad of [
      "https://127.0.0.1:5432/x",
      "http://fcm.googleapis.com/a",
      "https://fcm.googleapis.com.evil.example/a",
      "https://evilpush.apple.com/a",
      "https://fcm.googleapis.com:8443/a",
      "https://example.com/a",
    ]) expect((await put(c, bad)).status, bad).toBe(400);
  });

  it("계정당 10개까지만 남기고 오래된 것부터 지운다", async () => {
    const { c, deps } = await setup();
    await signup(c);
    for (let i = 0; i < 12; i++) await put(c, `https://fcm.googleapis.com/fcm/send/${i}`);
    const { rows } = await deps.db.query("select endpoint from push_subs order by endpoint");
    expect(rows).toHaveLength(10);
    expect(rows.map((r) => r.endpoint)).not.toContain("https://fcm.googleapis.com/fcm/send/0");
    expect(rows.map((r) => r.endpoint)).toContain("https://fcm.googleapis.com/fcm/send/11");
  });

  it("발송에는 10초 제한을 둔다", async () => {
    const spy = vi.spyOn(webpush, "sendNotification").mockResolvedValue({} as never);
    const { publicKey, privateKey } = webpush.generateVAPIDKeys();
    await makeSender({ subject: "mailto:a@b.kr", publicKey, privateKey })(
      { endpoint: "https://fcm.googleapis.com/fcm/send/a", keys },
      { title: "t", body: "b", url: "/" },
    );
    expect(spy.mock.calls[0]![2]).toEqual({ timeout: 10_000 });
    spy.mockRestore();
  });
});

describe("요청 크기와 보안 헤더", () => {
  it("64KB가 넘는 요청은 413", async () => {
    const { app } = await setup();
    const res = await from(app, "203.0.113.9", "/api/login", { username: "a", password: "b", junk: "x".repeat(100_000) });
    expect(res.status).toBe(413);
  });

  it("끼워 넣기와 형식 추측을 막는 헤더를 붙인다", async () => {
    const { app } = await setup();
    const res = await app.request("/api/health");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
  });
});

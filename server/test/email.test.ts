import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { makeMailer } from "../src/mail";
import { client, lastCode, mailbox, testDeps } from "./helpers";

async function setup(overrides = {}) {
  const deps = await testDeps(overrides);
  const app = buildApp(deps);
  return { deps, app, c: client(app) };
}
const post = (c: ReturnType<typeof client>, path: string, json: unknown) => c.req(path, { method: "POST", json });
const sendCode = (c: ReturnType<typeof client>, email: string) => post(c, "/api/email/code", { email });
const signup = (c: ReturnType<typeof client>, email: string, code: string, username = "newbie") =>
  post(c, "/api/signup", { email, code, username, password: "password1" });

describe("이메일 인증", () => {
  it("받은 번호로만 가입되고, 번호는 원문으로 저장하지 않으며 한 번만 쓴다", async () => {
    const { c, app, deps } = await setup();
    expect((await sendCode(c, " Minji@Example.com ")).status).toBe(200);
    const code = lastCode("minji@example.com");
    expect(code).toMatch(/^\d{6}$/);
    expect((await deps.db.query("select code_hash from email_codes")).rows[0].code_hash).not.toBe(code);

    const res = await signup(c, "MINJI@example.com", code);
    expect(res.status).toBe(200);
    expect(res.body.email).toBe("minji@example.com");
    expect((await signup(client(app), "minji@example.com", code, "second")).status).toBe(400);
  });

  it("번호가 없거나 틀리면 400, 5번 틀리면 맞는 번호도 거절한다", async () => {
    const { c, app } = await setup();
    expect((await post(c, "/api/signup", { username: "newbie", password: "password1" })).status).toBe(400);
    await sendCode(c, "a@example.com");
    const code = lastCode("a@example.com");
    const wrong = code === "000000" ? "000001" : "000000";
    for (let i = 0; i < 5; i++) expect((await signup(client(app), "a@example.com", wrong)).status).toBe(400);
    expect((await signup(client(app), "a@example.com", code)).status).toBe(400);
  });

  it("10분이 지난 번호는 거절한다", async () => {
    const { c, deps } = await setup();
    await sendCode(c, "late@example.com");
    await deps.db.query("update email_codes set expires_at = now() - interval '1 second'");
    expect((await signup(c, "late@example.com", lastCode("late@example.com"))).status).toBe(400);
  });

  it("아이디가 겹치면 번호를 쓰지 않고 남겨 둔다", async () => {
    const { c, app } = await setup();
    await sendCode(c, "one@example.com");
    await signup(c, "one@example.com", lastCode("one@example.com"), "taken");
    const other = client(app);
    await sendCode(other, "two@example.com");
    const code = lastCode("two@example.com");
    expect((await signup(other, "two@example.com", code, "taken")).status).toBe(409);
    expect((await signup(other, "two@example.com", code, "free_name")).status).toBe(200);
  });

  it("같은 주소로는 1분에 한 번만 보낸다", async () => {
    const { c, deps } = await setup();
    await sendCode(c, "b@example.com");
    expect((await sendCode(c, "b@example.com")).status).toBe(429);
    expect(mailbox.get("b@example.com")).toHaveLength(1);
    await deps.db.query("update email_codes set sent_at = now() - interval '61 seconds'");
    expect((await sendCode(c, "b@example.com")).status).toBe(200);
  });

  it("이미 가입한 주소도 응답은 같고, 번호 대신 안내 메일이 간다", async () => {
    const { c, app, deps } = await setup();
    await sendCode(c, "old@example.com");
    await signup(c, "old@example.com", lastCode("old@example.com"), "olduser");
    mailbox.clear();
    await deps.db.query("delete from email_codes");

    const res = await sendCode(client(app), "old@example.com");
    expect(res.status).toBe(200);
    expect(mailbox.get("old@example.com")![0]).toContain("이미 가입");
    expect(mailbox.get("old@example.com")![0]).not.toMatch(/\d{6}/);
  });

  it("발송에 실패하면 502이고 바로 다시 시도할 수 있다", async () => {
    const sendMail = vi.fn(async () => {});
    sendMail.mockRejectedValueOnce(new Error("resend down"));
    const { c } = await setup({ sendMail });
    expect((await sendCode(c, "c@example.com")).status).toBe(502);
    expect((await sendCode(c, "c@example.com")).status).toBe(200);
  });

  it("주소 형식이 아니면 400", async () => {
    const { c } = await setup();
    expect((await sendCode(c, "not-an-email")).status).toBe(400);
  });
});

describe("makeMailer", () => {
  const from = "SchoolLOG <no-reply@schoollog.pma.kr>";

  it("Resend API에 키를 담아 보낸다. 실패 응답이면 던진다", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    await makeMailer("re_test", from, false, f as unknown as typeof fetch)("a@b.kr", "제목", "본문");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer re_test");
    expect(JSON.parse(init.body as string)).toEqual({ from, to: "a@b.kr", subject: "제목", text: "본문" });

    f.mockResolvedValueOnce(new Response("{}", { status: 403 }));
    await expect(makeMailer("re_test", from, false, f as unknown as typeof fetch)("a@b.kr", "s", "t")).rejects.toThrow("403");
  });

  it("키가 없으면 개발에서는 서버 화면에 출력하고, 운영에서는 실패한다", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await makeMailer("", from, false)("a@b.kr", "제목", "번호 123456");
    expect(log.mock.calls[0]!.join(" ")).toContain("123456");
    log.mockClear();
    await expect(makeMailer("", from, true)("a@b.kr", "제목", "번호 123456")).rejects.toThrow();
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});

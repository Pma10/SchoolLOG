import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { toIcs } from "../src/domain/ics";
import { client, testDeps } from "./helpers";

const fakeGoogle = async (cred: string) => ({ sub: cred, email: `${cred}@x.com` });
const at = new Date("2026-12-16T00:00:00Z");

describe("toIcs", () => {
  const ics = toIcs([{ id: "e1", date: "2026-12-31", kind: "수행평가", subject: "수학", title: "미적분; 서술형, 1차", memo: "범위:\n3단원", createdAt: at }]);

  it("종일 일정으로 만들고 특수문자를 이스케이프한다", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("\r\nDTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101\r\n");
    expect(ics).toContain("\r\nSUMMARY:[수행평가] 수학 미적분\\; 서술형\\, 1차\r\n");
    expect(ics).toContain("\r\nDESCRIPTION:범위:\\n3단원\r\n");
    expect(ics).toContain("\r\nUID:e1@schoollog\r\nDTSTAMP:20261216T000000Z\r\n");
  });

  it("긴 줄은 75바이트 안으로 접고, 한글 글자를 쪼개지 않는다", () => {
    const long = toIcs([{ id: "e2", date: "2026-12-16", kind: "기타", subject: "", title: "가".repeat(100), memo: "", createdAt: at }]);
    for (const line of long.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(long.replaceAll("\r\n ", "")).toContain("가".repeat(100));
  });
});

async function setup() {
  const app = buildApp(await testDeps({ verifyGoogle: fakeGoogle }));
  const c = client(app);
  await c.req("/api/session", { method: "POST" });
  await c.req("/api/events", { method: "POST", json: { date: "2026-12-16", kind: "시험", title: "중간고사", remindDaysBefore: null } });
  return { app, c };
}

describe("캘린더 구독 링크", () => {
  it("만들기 전에는 없고, 만들면 쿠키 없이 내 일정만 받아간다", async () => {
    const { app, c } = await setup();
    expect((await c.req("/api/calendar/link")).body).toEqual({ token: null });

    const other = client(app);
    await other.req("/api/session", { method: "POST" });
    await other.req("/api/events", { method: "POST", json: { date: "2026-12-17", kind: "과제", title: "남의 것", remindDaysBefore: null } });

    const { token } = (await c.req("/api/calendar/link", { method: "POST" })).body;
    expect(token).toMatch(/^[A-Za-z0-9_-]{32,}$/);
    expect((await c.req("/api/calendar/link")).body).toEqual({ token });

    const res = await app.request(`/api/feed/${token}.ics`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/calendar");
    const body = await res.text();
    expect(body).toContain("중간고사");
    expect(body).not.toContain("남의 것");
  });

  it("새 링크를 만들면 옛 링크는 끊긴다", async () => {
    const { app, c } = await setup();
    const first = (await c.req("/api/calendar/link", { method: "POST" })).body.token;
    const second = (await c.req("/api/calendar/link", { method: "POST" })).body.token;
    expect(second).not.toBe(first);
    expect((await app.request(`/api/feed/${first}.ics`)).status).toBe(404);
    expect((await app.request(`/api/feed/${second}.ics`)).status).toBe(200);
  });

  it("없는 토큰·확장자 없는 주소는 404, 링크 만들기는 세션이 필요", async () => {
    const { app, c } = await setup();
    const { token } = (await c.req("/api/calendar/link", { method: "POST" })).body;
    expect((await app.request("/api/feed/nope.ics")).status).toBe(404);
    expect((await app.request(`/api/feed/${token}`)).status).toBe(404);
    expect((await client(app).req("/api/calendar/link", { method: "POST" })).status).toBe(401);
  });

  it("구글 로그인으로 기존 계정과 합쳐져도 등록해 둔 링크는 계속 된다", async () => {
    const { app, c } = await setup();
    const phone = client(app);
    await phone.req("/api/session", { method: "POST" });
    await phone.req("/api/auth/google", { method: "POST", json: { credential: "me" } });

    const { token } = (await c.req("/api/calendar/link", { method: "POST" })).body;
    await c.req("/api/auth/google", { method: "POST", json: { credential: "me" } });
    expect((await c.req("/api/calendar/link")).body).toEqual({ token });
    expect((await app.request(`/api/feed/${token}.ics`)).status).toBe(200);
  });
});

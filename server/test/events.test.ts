import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { client, testDeps } from "./helpers";

async function twoUsers() {
  const app = buildApp(await testDeps());
  const a = client(app);
  const b = client(app);
  await a.req("/api/session", { method: "POST" });
  await b.req("/api/session", { method: "POST" });
  return { a, b };
}

const ev = { date: "2026-12-20", kind: "수행평가", subject: "수학", title: "미적분 서술형", memo: "계산기", remindDaysBefore: 1 };

describe("events", () => {
  it("생성 → 목록 → 수정 → 삭제", async () => {
    const { a } = await twoUsers();
    const created = await a.req("/api/events", { method: "POST", json: ev });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject(ev);

    const list = await a.req("/api/events?from=2026-12-01&to=2026-12-31");
    expect(list.body).toHaveLength(1);

    const patched = await a.req(`/api/events/${created.body.id}`, { method: "PATCH", json: { title: "수정됨", remindDaysBefore: null } });
    expect(patched.body).toMatchObject({ title: "수정됨", remindDaysBefore: null, kind: "수행평가" });

    expect((await a.req(`/api/events/${created.body.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await a.req("/api/events?from=2026-12-01&to=2026-12-31")).body).toEqual([]);
  });

  it("범위 밖 일정은 목록에서 제외", async () => {
    const { a } = await twoUsers();
    await a.req("/api/events", { method: "POST", json: ev });
    expect((await a.req("/api/events?from=2027-01-01&to=2027-01-31")).body).toEqual([]);
  });

  it("다른 사용자의 일정은 수정·삭제할 수 없다 (404)", async () => {
    const { a, b } = await twoUsers();
    const { body } = await a.req("/api/events", { method: "POST", json: ev });
    expect((await b.req(`/api/events/${body.id}`, { method: "PATCH", json: { title: "해킹" } })).status).toBe(404);
    expect((await b.req(`/api/events/${body.id}`, { method: "DELETE" })).status).toBe(404);
    expect((await b.req("/api/events?from=2026-12-01&to=2026-12-31")).body).toEqual([]);
  });

  it("잘못된 입력은 400", async () => {
    const { a } = await twoUsers();
    for (const bad of [
      { ...ev, kind: "잡담" },
      { ...ev, title: "" },
      { ...ev, date: "12/20" },
      { ...ev, remindDaysBefore: 31 },
    ]) {
      expect((await a.req("/api/events", { method: "POST", json: bad })).status).toBe(400);
    }
  });
});

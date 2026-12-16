import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { client, testDeps } from "./helpers";

const fakeGoogle = async (cred: string) => ({ sub: cred, email: `${cred}@x.com` });

async function setup(overrides = {}) {
  const deps = await testDeps({ verifyGoogle: fakeGoogle, ...overrides });
  return { deps, app: buildApp(deps) };
}

describe("session", () => {
  it("쿠키가 있으면 같은 owner, 없으면 새 owner", async () => {
    const { app } = await setup();
    const a = client(app);
    const first = await a.req("/api/session", { method: "POST" });
    const second = await a.req("/api/session", { method: "POST" });
    expect(first.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);
    const b = client(app);
    expect((await b.req("/api/session", { method: "POST" })).body.id).not.toBe(first.body.id);
  });

  it("쿠키는 httpOnly", async () => {
    const { app } = await setup();
    const res = await app.request("/api/session", { method: "POST" });
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly/i);
  });
});

describe("/api/me", () => {
  it("쿠키 없이 401", async () => {
    const { app } = await setup();
    expect((await client(app).req("/api/me")).status).toBe(401);
  });

  it("PATCH 후 GET에 반영된다", async () => {
    const { app } = await setup();
    const c = client(app);
    await c.req("/api/session", { method: "POST" });
    const school = { office: "Z10", code: "0000000", name: "예시고등학교", kind: "고등학교" };
    const patch = await c.req("/api/me", {
      method: "PATCH",
      json: { school, grade: 2, classNm: "3", allergies: [6, 5, 5], allergyHide: true, mealTime: "08:00" },
    });
    expect(patch.status).toBe(200);
    const me = (await c.req("/api/me")).body;
    expect(me).toMatchObject({ school, grade: 2, classNm: "3", allergies: [5, 6], allergyHide: true, mealTime: "08:00", remindTime: "19:00" });
  });

  it("잘못된 값은 400", async () => {
    const { app } = await setup();
    const c = client(app);
    await c.req("/api/session", { method: "POST" });
    for (const bad of [{ allergies: [1, 19] }, { grade: 9 }, { mealTime: "25:00" }, { nope: 1 }]) {
      expect((await c.req("/api/me", { method: "PATCH", json: bad })).status).toBe(400);
    }
  });
});

describe("POST /api/auth/google", () => {
  it("처음 로그인하면 현재 owner에 계정이 붙는다", async () => {
    const { app } = await setup();
    const c = client(app);
    const { body } = await c.req("/api/session", { method: "POST" });
    const res = await c.req("/api/auth/google", { method: "POST", json: { credential: "g1" } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: body.id, email: "g1@x.com" });
  });

  it("이미 계정이 있으면 익명 owner의 데이터를 옮기고 설정은 덮어쓰지 않는다", async () => {
    const { app, deps } = await setup();
    const { db } = deps;
    // 기기 A: 로그인한 owner, 학년 2, 일정 1개
    const a = client(app);
    const aId = (await a.req("/api/session", { method: "POST" })).body.id;
    await a.req("/api/me", { method: "PATCH", json: { grade: 2 } });
    await a.req("/api/auth/google", { method: "POST", json: { credential: "g1" } });
    await db.query("insert into events(owner_id,date,kind,title) values ($1,'2026-12-20','시험','A의 일정')", [aId]);
    // 기기 B: 익명 owner, 학년 1, 일정 1개, 구독 1개, 시간표 수정 1개
    const b = client(app);
    const bId = (await b.req("/api/session", { method: "POST" })).body.id;
    await b.req("/api/me", { method: "PATCH", json: { grade: 1 } });
    await db.query("insert into events(owner_id,date,kind,title) values ($1,'2026-12-21','과제','B의 일정')", [bId]);
    await db.query("insert into push_subs(endpoint,owner_id,keys) values ('https://p/1',$1,'{}')", [bId]);
    await db.query("insert into timetable_overrides(owner_id,weekday,period,subject) values ($1,3,3,'물리')", [bId]);

    const res = await b.req("/api/auth/google", { method: "POST", json: { credential: "g1" } });
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(aId);
    expect(res.body.grade).toBe(2);
    expect(b.cookie).toBe(`sid=${aId}`);

    expect((await db.query("select count(*)::int n from events where owner_id=$1", [aId])).rows[0].n).toBe(2);
    expect((await db.query("select owner_id from push_subs where endpoint='https://p/1'")).rows[0].owner_id).toBe(aId);
    expect((await db.query("select count(*)::int n from timetable_overrides where owner_id=$1", [aId])).rows[0].n).toBe(1);
    expect((await db.query("select count(*)::int n from owners where id=$1", [bId])).rows[0].n).toBe(0);
  });

  it("검증에 실패하면 401이고 DB는 그대로", async () => {
    const { app, deps } = await setup({
      verifyGoogle: async () => {
        throw new Error("bad token");
      },
    });
    const c = client(app);
    await c.req("/api/session", { method: "POST" });
    const res = await c.req("/api/auth/google", { method: "POST", json: { credential: "x" } });
    expect(res.status).toBe(401);
    expect((await deps.db.query("select google_sub from owners")).rows[0].google_sub).toBeNull();
  });
});

describe("DELETE /api/me (탈퇴)", () => {
  it("내 계정과 일정·시간표 수정·알림 구독을 모두 지우고 쿠키를 버린다. 남의 것은 그대로", async () => {
    const { app, deps } = await setup();
    const me = client(app);
    const other = client(app);
    for (const c of [me, other]) {
      await c.req("/api/session", { method: "POST" });
      await c.req("/api/events", { method: "POST", json: { date: "2026-12-16", kind: "시험", title: "중간", remindDaysBefore: null } });
      await c.req("/api/timetable/overrides", { method: "PUT", json: { weekday: 1, period: 1, subject: "일본어" } });
      await c.req("/api/push", { method: "PUT", json: { endpoint: `https://p/${c.cookie}`, keys: { p256dh: "a", auth: "b" } } });
    }
    await me.req("/api/auth/google", { method: "POST", json: { credential: "탈퇴자" } });
    const oldCookie = me.cookie;

    const res = await me.req("/api/me", { method: "DELETE" });
    expect(res.status).toBe(200);
    expect(me.cookie).toBe("sid=");

    for (const table of ["owners", "events", "timetable_overrides", "push_subs"]) {
      const { rows } = await deps.db.query(`select count(*)::int as n from ${table}`);
      expect(rows[0].n, table).toBe(1);
    }
    me.cookie = oldCookie;
    expect((await me.req("/api/me")).status).toBe(401);
  });

  it("세션이 없으면 401", async () => {
    const { app } = await setup();
    expect((await client(app).req("/api/me", { method: "DELETE" })).status).toBe(401);
  });
});

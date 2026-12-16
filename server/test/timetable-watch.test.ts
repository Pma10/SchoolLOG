import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import type { Sender } from "../src/push/send";
import { watchTimetables } from "../src/push/timetable-watch";
import { client, testDeps } from "./helpers";

// 2026-12-16은 수요일. KST 07:00은 전날 22:00Z, KST 18:00은 당일 09:00Z
const MORNING = "2026-12-15T22:00:00Z";
const NOON = "2026-12-16T03:00:00Z";
const EVENING = "2026-12-16T09:00:00Z";

const row = (date: string, period: number, subject: string) => ({ ALL_TI_YMD: date, PERIO: String(period), ITRT_CNTNT: subject });
const base = () => [row("20261216", 1, "수학"), row("20261216", 2, "국어"), row("20261217", 1, "영어"), row("20261221", 1, "체육")];

async function world() {
  const state = { rows: base() };
  const neis = vi.fn(async () => state.rows.map((r) => ({ ...r })));
  const deps = await testDeps({ neis });
  const send = vi.fn<Sender>(async () => "ok");
  const addOwner = async (o: { classNm?: string; ttAlert?: boolean } = {}) => {
    const { rows } = await deps.db.query(
      `insert into owners(school_office, school_code, school_name, school_kind, grade, class_nm, tt_alert)
       values ('Z10','0000000','예시','고등학교',2,$1,$2) returning id`,
      [o.classNm ?? "3", o.ttAlert ?? true],
    );
    await deps.db.query("insert into push_subs(endpoint, owner_id, keys) values ($1,$2,'{}')", [`https://p/${rows[0].id}`, rows[0].id]);
    return rows[0].id as string;
  };
  const set = (date: string, period: number, subject: string) =>
    (state.rows = state.rows.map((r) => (r.ALL_TI_YMD === date && r.PERIO === String(period) ? row(date, period, subject) : r)));
  return { deps, send, neis, state, set, addOwner, run: (now: string) => watchTimetables(new Date(now), { db: deps.db, neis, send }) };
}

describe("시간표 변동 알림", () => {
  it("처음 확인할 때와 그대로일 때는 보내지 않는다", async () => {
    const w = await world();
    await w.addOwner();
    await w.run(MORNING);
    await w.run(NOON);
    expect(w.send).not.toHaveBeenCalled();
  });

  it("오늘·다음 수업일이 바뀌면 한 번에 묶어 한 번만 보낸다", async () => {
    const w = await world();
    await w.addOwner();
    await w.run(MORNING);
    w.set("20261216", 1, "과학");
    w.set("20261217", 1, "음악");
    await w.run(NOON);
    await w.run(NOON);
    expect(w.send).toHaveBeenCalledTimes(1);
    expect(w.send.mock.calls[0]![1]).toEqual({
      title: "시간표가 바뀌었어요",
      body: "12/16(수) 1교시 수학 → 과학\n12/17(목) 1교시 영어 → 음악",
      url: "/timetable",
    });
  });

  it("교시가 없어지거나 생긴 것도 알린다", async () => {
    const w = await world();
    await w.addOwner();
    await w.run(MORNING);
    w.state.rows = [...w.state.rows.filter((r) => !(r.ALL_TI_YMD === "20261216" && r.PERIO === "2")), row("20261216", 3, "자습")];
    await w.run(NOON);
    expect(w.send.mock.calls[0]![1].body).toBe("12/16(수) 2교시 국어 → 없음\n12/16(수) 3교시 없음 → 자습");
  });

  it("먼 날짜의 변경은 그 날이 다음 수업일이 되었을 때 알린다", async () => {
    const w = await world();
    await w.addOwner();
    await w.run(MORNING);
    w.set("20261221", 1, "미술");
    await w.run(NOON);
    expect(w.send).not.toHaveBeenCalled();
    await w.run("2026-12-17T22:00:00Z"); // 12-18(금) 07:00, 다음 수업일은 12-21
    expect(w.send.mock.calls[0]![1].body).toBe("12/21(월) 1교시 체육 → 미술");
  });

  it("방과 후 확인에서는 지나간 오늘 수업은 알리지 않는다", async () => {
    const w = await world();
    await w.addOwner();
    await w.run(MORNING);
    w.set("20261216", 1, "과학");
    await w.run(EVENING);
    expect(w.send).not.toHaveBeenCalled();
  });

  it("직접 고친 칸과 알림을 끈 사람은 제외하고, 같은 반은 한 번만 조회한다", async () => {
    const w = await world();
    const edited = await w.addOwner();
    await w.addOwner({ ttAlert: false });
    const plain = await w.addOwner();
    // 수요일(3) 1교시를 직접 고쳐 둔 사람
    await w.deps.db.query("insert into timetable_overrides(owner_id, weekday, period, subject) values ($1, 3, 1, '선택과목')", [edited]);
    await w.run(MORNING);
    expect(w.neis).toHaveBeenCalledTimes(1);
    w.set("20261216", 1, "과학");
    await w.run(NOON);
    expect(w.send.mock.calls.map((c) => c[0].endpoint)).toEqual([`https://p/${plain}`]);
  });

  it("나이스가 빈 응답을 줘도 지워진 것으로 알리지 않고, 기준은 남는다", async () => {
    const w = await world();
    await w.addOwner();
    await w.run(MORNING);
    w.state.rows = [];
    await w.run(NOON);
    expect(w.send).not.toHaveBeenCalled();
    w.state.rows = base();
    w.set("20261216", 1, "과학");
    await w.run(NOON);
    expect(w.send).toHaveBeenCalledTimes(1);
  });

  it("바뀐 반의 화면용 캐시를 비워, 알림을 누르면 새 시간표가 보인다", async () => {
    const w = await world();
    await w.addOwner();
    await w.run(MORNING);
    for (const cls of ["3", "31"]) {
      await w.deps.db.query("insert into neis_cache(key, payload) values ($1, '[]')", [`tt:hisTimetable:Z10:0000000:2:${cls}:2026-12-14:2026-12-18`]);
    }
    w.set("20261216", 1, "과학");
    await w.run(NOON);
    const { rows } = await w.deps.db.query("select key from neis_cache");
    expect(rows.map((r) => r.key)).toEqual(["tt:hisTimetable:Z10:0000000:2:31:2026-12-14:2026-12-18"]);
  });

  it("한 반의 조회가 실패해도 다른 반은 알린다", async () => {
    const w = await world();
    await w.addOwner({ classNm: "1" });
    await w.addOwner({ classNm: "3" });
    await w.run(MORNING);
    w.set("20261216", 1, "과학");
    const real = w.neis.getMockImplementation()!;
    w.neis.mockImplementation(async (...args: any[]) => {
      if (args[1]?.CLASS_NM === "1") throw new Error("boom");
      return real();
    });
    await w.run(NOON);
    expect(w.send).toHaveBeenCalledTimes(1);
  });

  it("설정에서 끄고 켤 수 있고 기본은 켜짐", async () => {
    const c = client(buildApp(await testDeps()));
    await c.req("/api/session", { method: "POST" });
    expect((await c.req("/api/me")).body.ttAlert).toBe(true);
    expect((await c.req("/api/me", { method: "PATCH", json: { ttAlert: false } })).body.ttAlert).toBe(false);
  });
});

import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import type { Sender } from "../src/push/send";
import { tick } from "../src/push/scheduler";
import type { WeatherApi } from "../src/weather/open-meteo";
import { client, signup, testDeps } from "./helpers";

const dry = { tempC: 14, minC: 9, maxC: 18, code: 3, rainChance: 10, rainMm: 0, raining: false, rainHours: [] as number[] };

async function world() {
  const state = {
    schedule: [] as object[],
    meals: [] as object[],
    timetable: [] as object[],
  };
  const neis = vi.fn(async (endpoint: string) => {
    if (endpoint === "SchoolSchedule") return state.schedule;
    if (endpoint === "schoolInfo") return [{ ORG_RDNMA: "가상특별시 예시구 견본로 1" }];
    if (endpoint === "mealServiceDietInfo") return state.meals;
    if (endpoint === "hisTimetable") return state.timetable;
    return [];
  });
  const weather: WeatherApi = {
    geocode: vi.fn(async () => ({ lat: 37.53, lon: 126.97, name: "예시구" })),
    forecast: vi.fn(async () => dry),
  };
  const deps = await testDeps({ neis: neis as any, weather });
  const send = vi.fn<Sender>(async () => "ok");
  const addOwner = async (o: { schedule_alert?: boolean; brief_time?: string | null; remind_time?: string; allergies?: number[]; grade?: number; classNm?: string } = {}) => {
    const { rows } = await deps.db.query(
      `insert into owners(school_office, school_code, school_name, school_kind, grade, class_nm, remind_time, schedule_alert, brief_time, allergies)
       values ('Z10','0000000','예시','고등학교',$1,$2,$3,$4,$5,$6) returning id`,
      [o.grade ?? 2, o.classNm ?? "3", o.remind_time ?? "19:00", o.schedule_alert ?? true, o.brief_time ?? null, o.allergies ?? []],
    );
    await deps.db.query("insert into push_subs(endpoint, owner_id, keys) values ($1,$2,'{}')", [`https://p/${rows[0].id}`, rows[0].id]);
    return rows[0].id as string;
  };
  return { deps, send, neis, state, addOwner, run: (now: string) => tick(new Date(now), { db: deps.db, neis: neis as any, send, weather }) };
}

const row = (date: string, period: number, subject: string) => ({ ALL_TI_YMD: date, PERIO: String(period), ITRT_CNTNT: subject });
const holiday = [{ AA_YMD: "20261218", EVENT_NM: "재량휴업일", SBTR_DD_SC_NM: "휴업일", TW_GRADE_EVENT_YN: "Y" }];
// 2026-12-17(목) 19:00 KST = 10:00Z. 내일은 12-18(금)
const EVENING = "2026-12-17T10:00:00Z";

describe("학사일정 알림", () => {
  it("내일이 휴업일이면 하루 전에 한 번만 알린다", async () => {
    const w = await world();
    await w.addOwner();
    w.state.schedule = holiday;
    await w.run(EVENING);
    expect(w.send).toHaveBeenCalledTimes(1);
    expect(w.send.mock.calls[0]![1]).toEqual({ title: "내일 쉬는 날이에요", body: "재량휴업일", url: "/calendar" });
    await w.run(EVENING);
    expect(w.send).toHaveBeenCalledTimes(1);
  });

  it("휴업일이 아니면 학사일정으로 알리고, 일정이 없으면 보내지 않는다", async () => {
    const w = await world();
    await w.addOwner();
    w.state.schedule = [{ AA_YMD: "20261218", EVENT_NM: "2학기 기말고사", SBTR_DD_SC_NM: "수업일", TW_GRADE_EVENT_YN: "Y" }];
    await w.run(EVENING);
    expect(w.send.mock.calls[0]![1]).toMatchObject({ title: "내일 학사일정", body: "2학기 기말고사" });

    const empty = await world();
    await empty.addOwner();
    await empty.run(EVENING);
    expect(empty.send).not.toHaveBeenCalled();
  });

  it("학사일정 알림을 끄면 보내지 않는다", async () => {
    const w = await world();
    await w.addOwner({ schedule_alert: false });
    w.state.schedule = holiday;
    await w.run(EVENING);
    expect(w.send).not.toHaveBeenCalled();
  });
});

describe("아침 브리핑", () => {
  // 2026-12-17 07:30 KST = 2026-12-16T22:30Z
  const MORNING = "2026-12-16T22:30:00Z";

  it("날씨·급식·일정·시간표를 한 통으로 보낸다", async () => {
    const w = await world();
    const id = await w.addOwner({ brief_time: "07:30", allergies: [10] });
    await w.deps.db.query("insert into events(owner_id,date,kind,subject,title) values ($1,'2026-12-17','수행평가','수학','서술형')", [id]);
    w.state.meals = [{ MLSV_YMD: "20261217", MMEAL_SC_CODE: "2", DDISH_NM: "밥<br/>돈까스 (10)", CAL_INFO: "800 Kcal" }];
    w.state.timetable = [row("20261217", 1, "수학"), row("20261217", 2, "영어")];
    await w.run(MORNING);
    expect(w.send).toHaveBeenCalledTimes(1);
    expect(w.send.mock.calls[0]![1]).toEqual({
      title: "오늘의 브리핑",
      body: "날씨: 14° (9°~18°)\n급식: 밥\n⚠ 알레르기: 돈까스\n일정: 수행평가 수학 서술형\n시간표: 2교시 · 수학 · 영어",
      url: "/",
    });
    await w.run(MORNING);
    expect(w.send).toHaveBeenCalledTimes(1);
  });

  it("브리핑 시각을 정하지 않았으면 보내지 않는다", async () => {
    const w = await world();
    await w.addOwner();
    w.state.meals = [{ MLSV_YMD: "20261217", MMEAL_SC_CODE: "2", DDISH_NM: "밥" }];
    await w.run(MORNING);
    expect(w.send).not.toHaveBeenCalled();
  });

  it("설정에서 브리핑 시각과 학사일정 알림을 바꿀 수 있다", async () => {
    const c = client(buildApp(await testDeps()));
    await signup(c);
    const me = (await c.req("/api/me")).body;
    expect(me).toMatchObject({ scheduleAlert: true, briefTime: null });
    const patched = await c.req("/api/me", { method: "PATCH", json: { scheduleAlert: false, briefTime: "07:30" } });
    expect(patched.body).toMatchObject({ scheduleAlert: false, briefTime: "07:30" });
    expect((await c.req("/api/me", { method: "PATCH", json: { briefTime: "25:00" } })).status).toBe(400);
  });
});

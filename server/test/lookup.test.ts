import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { NeisError } from "../src/neis/client";
import type { NeisFetcher } from "../src/neis/types";
import { client, signup, testDeps } from "./helpers";

const school = { office: "Z10", code: "0000000", name: "예시고등학교", kind: "고등학교" };

async function setup(neis: NeisFetcher, me: object = { school, grade: 2, classNm: "3", allergies: [10] }) {
  const app = buildApp(await testDeps({ neis }));
  const c = client(app);
  await signup(c);
  await c.req("/api/me", { method: "PATCH", json: me });
  return c;
}

const mealRow = { MLSV_YMD: "20261216", MMEAL_SC_CODE: "2", DDISH_NM: "돈까스 (10)<br/>밥", CAL_INFO: "800 Kcal" };
const range = "from=2026-12-14&to=2026-12-18";

describe("GET /api/meals", () => {
  it("내 알레르기와 겹치는 메뉴에 conflict 표시", async () => {
    const neis = vi.fn(async () => [mealRow]);
    const c = await setup(neis);
    const res = await c.req(`/api/meals?${range}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        date: "2026-12-16",
        mealType: 2,
        dishes: [
          { name: "돈까스", allergens: [10], conflict: true },
          { name: "밥", allergens: [], conflict: false },
        ],
        kcal: "800 Kcal",
        nutrients: null,
        origin: null,
      },
    ]);
    expect(neis).toHaveBeenCalledWith("mealServiceDietInfo", {
      ATPT_OFCDC_SC_CODE: "Z10",
      SD_SCHUL_CODE: "0000000",
      MLSV_FROM_YMD: "20261214",
      MLSV_TO_YMD: "20261218",
    });
  });

  it("급식이 없는 기간은 빈 배열", async () => {
    const c = await setup(async () => []);
    const res = await c.req(`/api/meals?${range}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("학교가 없으면 409", async () => {
    const c = await setup(async () => [], {});
    expect((await c.req(`/api/meals?${range}`)).status).toBe(409);
  });

  it("46일 범위나 잘못된 범위는 400", async () => {
    const c = await setup(async () => []);
    expect((await c.req("/api/meals?from=2026-12-01&to=2027-01-15")).status).toBe(400);
    expect((await c.req("/api/meals?from=2026-12-10&to=2026-12-01")).status).toBe(400);
    expect((await c.req("/api/meals?from=x&to=y")).status).toBe(400);
  });

  it("나이스가 죽고 캐시도 없으면 502", async () => {
    const c = await setup(async () => {
      throw new NeisError("down");
    });
    const res = await c.req(`/api/meals?${range}`);
    expect(res.status).toBe(502);
    expect(typeof res.body.error).toBe("string");
  });
});

describe("GET /api/timetable", () => {
  const rows = [
    { ALL_TI_YMD: "20261216", PERIO: "3", ITRT_CNTNT: "수학" },
    { ALL_TI_YMD: "20261216", PERIO: "1", ITRT_CNTNT: "국어" },
  ];

  it("학교 종류에 맞는 엔드포인트와 학년·반으로 호출한다", async () => {
    const neis = vi.fn(async () => rows);
    const c = await setup(neis);
    await c.req(`/api/timetable?${range}`);
    expect(neis).toHaveBeenCalledWith("hisTimetable", {
      ATPT_OFCDC_SC_CODE: "Z10",
      SD_SCHUL_CODE: "0000000",
      GRADE: "2",
      CLASS_NM: "3",
      TI_FROM_YMD: "20261214",
      TI_TO_YMD: "20261218",
    });
  });

  it("교시 순으로 정렬하고 override를 적용한다", async () => {
    const c = await setup(async () => rows);
    // 2026-12-16은 수요일(3)
    const put = await c.req("/api/timetable/overrides", { method: "PUT", json: { weekday: 3, period: 3, subject: "물리" } });
    expect(put.status).toBe(200);
    const res = await c.req(`/api/timetable?${range}`);
    expect(res.body).toEqual([
      { date: "2026-12-16", period: 1, subject: "국어", overridden: false },
      { date: "2026-12-16", period: 3, subject: "물리", overridden: true },
    ]);
    await c.req("/api/timetable/overrides", { method: "PUT", json: { weekday: 3, period: 3, subject: null } });
    expect((await c.req(`/api/timetable?${range}`)).body[1].subject).toBe("수학");
  });

  it("학년·반이 없으면 409", async () => {
    const c = await setup(async () => rows, { school });
    expect((await c.req(`/api/timetable?${range}`)).status).toBe(409);
  });

  it("override 입력 검증", async () => {
    const c = await setup(async () => rows);
    expect((await c.req("/api/timetable/overrides", { method: "PUT", json: { weekday: 6, period: 1, subject: "x" } })).status).toBe(400);
  });
});

describe("GET /api/schedule", () => {
  const row = (AA_YMD: string, EVENT_NM: string, extra: Record<string, string> = {}) => ({
    AA_YMD, EVENT_NM, SBTR_DD_SC_NM: "해당없음", ONE_GRADE_EVENT_YN: "Y", TW_GRADE_EVENT_YN: "Y", ...extra,
  });

  it("학사일정을 날짜순으로, 토요휴업일·다른 학년 행사·중복은 빼고 돌려준다", async () => {
    const neis = vi.fn(async () => [
      row("20261216", "체육대회"),
      row("20261214", "개교기념일", { SBTR_DD_SC_NM: "휴업일" }),
      row("20261214", "개교기념일", { SBTR_DD_SC_NM: "휴업일" }), // 주간/야간 중복
      row("20261219", "토요휴업일", { SBTR_DD_SC_NM: "휴업일" }),
      row("20261215", "1학년 수련회", { TW_GRADE_EVENT_YN: "N" }),
    ]);
    const c = await setup(neis);
    const res = await c.req(`/api/schedule?${range}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { date: "2026-12-14", name: "개교기념일", holiday: true },
      { date: "2026-12-16", name: "체육대회", holiday: false },
    ]);
    expect(neis).toHaveBeenCalledWith("SchoolSchedule", {
      ATPT_OFCDC_SC_CODE: "Z10", SD_SCHUL_CODE: "0000000", AA_FROM_YMD: "20261214", AA_TO_YMD: "20261218",
    });
  });

  it("학교가 없으면 409", async () => {
    const c = await setup(async () => [], {});
    expect((await c.req(`/api/schedule?${range}`)).status).toBe(409);
  });
});

import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import type { NeisFetcher } from "../src/neis/types";
import { kstNow } from "../src/push/scheduler";
import { client, testDeps } from "./helpers";

const today = kstNow(new Date()).date;
const ymd = today.replaceAll("-", "");
const query = "office=Z10&code=0000000&grade=2&classNm=3";

function fakeNeis(): NeisFetcher {
  return vi.fn(async (endpoint) => {
    if (endpoint === "schoolInfo") return [{ SCHUL_NM: "예시고등학교", SCHUL_KND_SC_NM: "고등학교" }];
    if (endpoint === "mealServiceDietInfo") return [{ MLSV_YMD: ymd, MMEAL_SC_CODE: "2", DDISH_NM: "밥<br/>돈까스 (10)", CAL_INFO: "800 Kcal" }];
    if (endpoint === "hisTimetable") return [{ ALL_TI_YMD: ymd, PERIO: "1", ITRT_CNTNT: "수학" }];
    if (endpoint === "SchoolSchedule") return [{ AA_YMD: ymd, EVENT_NM: "체육대회", SBTR_DD_SC_NM: "수업일" }];
    return [];
  }) as unknown as NeisFetcher;
}

describe("GET /api/public/today", () => {
  it("로그인 없이 학교 이름·급식·시간표·학사일정을 돌려준다", async () => {
    const neis = fakeNeis();
    const app = buildApp(await testDeps({ neis }));
    const res = await client(app).req(`/api/public/today?${query}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      school: { name: "예시고등학교", kind: "고등학교" },
      date: today,
      meals: [{
        date: today, mealType: 2, kcal: "800 Kcal",
        dishes: [{ name: "밥", allergens: [], conflict: false }, { name: "돈까스", allergens: [10], conflict: false }],
      }],
      lessons: [{ date: today, period: 1, subject: "수학" }],
      schedule: [{ date: today, name: "체육대회", holiday: false }],
    });
  });

  it("같은 요청은 캐시를 쓴다", async () => {
    const neis = fakeNeis();
    const app = buildApp(await testDeps({ neis }));
    const c = client(app);
    await c.req(`/api/public/today?${query}`);
    await c.req(`/api/public/today?${query}`);
    expect(vi.mocked(neis).mock.calls.filter(([endpoint]) => endpoint === "hisTimetable")).toHaveLength(1);
  });

  it("학교가 없으면 404, 입력이 이상하면 400", async () => {
    const app = buildApp(await testDeps({ neis: async () => [] }));
    expect((await client(app).req(`/api/public/today?${query}`)).status).toBe(404);
    for (const q of ["office=Z10&code=0000000&grade=9&classNm=3", "office=Z10&code=0000000&grade=2&classNm=3a", "office=Z10&grade=2&classNm=3"]) {
      expect((await client(app).req(`/api/public/today?${q}`)).status, q).toBe(400);
    }
  });
});

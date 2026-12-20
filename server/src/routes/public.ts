import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app";
import { markConflicts } from "../domain/allergy";
import { toMeals } from "../domain/meal";
import { toSchedule } from "../domain/schedule";
import { toLessons } from "../domain/timetable";
import { TTL, cached } from "../neis/cache";
import { timetableEndpoint } from "../neis/client";
import { kstNow } from "../push/scheduler";
import { rateLimit } from "../ratelimit";
import { compact } from "./range";

const query = z.object({
  office: z.string().trim().regex(/^[A-Za-z0-9]{2,10}$/, "학교 지역 코드가 올바르지 않아요"),
  code: z.string().trim().regex(/^[A-Za-z0-9]{1,10}$/, "학교 코드가 올바르지 않아요"),
  grade: z.coerce.number().int().min(1).max(6),
  classNm: z.string().trim().regex(/^\d{1,3}$/, "반은 숫자예요"),
});

export function publicRoutes({ db, neis }: AppDeps) {
  const r = new Hono();

  // 로그인 없이 여는 오늘 페이지. 개인 일정·계정 정보 없이 학교 공개 정보만 돌려준다
  r.get("/public/today", rateLimit(60, 60_000), async (c) => {
    const { office, code, grade, classNm } = query.parse(c.req.query());
    const info = await cached(db, `school:${office}:${code}`, TTL.school, () =>
      neis("schoolInfo", { ATPT_OFCDC_SC_CODE: office, SD_SCHUL_CODE: code }),
    );
    const school = info[0];
    if (!school) return c.json({ error: "학교를 찾을 수 없어요" }, 404);
    const kind = school.SCHUL_KND_SC_NM ?? "고등학교";
    const endpoint = timetableEndpoint(kind);
    const { date } = kstNow(new Date());
    const ymd = compact(date);
    const range = { from: date, to: date };
    const [mealRows, ttRows, schedRows] = await Promise.all([
      cached(db, `meal:${office}:${code}:${range.from}:${range.to}`, TTL.meal, () =>
        neis("mealServiceDietInfo", {
          ATPT_OFCDC_SC_CODE: office, SD_SCHUL_CODE: code,
          MLSV_FROM_YMD: ymd, MLSV_TO_YMD: ymd,
        }),
      ),
      cached(db, `tt:${endpoint}:${office}:${code}:${grade}:${classNm}:${range.from}:${range.to}`, TTL.timetable, () =>
        neis(endpoint, {
          ATPT_OFCDC_SC_CODE: office, SD_SCHUL_CODE: code,
          GRADE: String(grade), CLASS_NM: classNm,
          TI_FROM_YMD: ymd, TI_TO_YMD: ymd,
        }),
      ),
      cached(db, `sched:${office}:${code}:${range.from}:${range.to}`, TTL.meal, () =>
        neis("SchoolSchedule", {
          ATPT_OFCDC_SC_CODE: office, SD_SCHUL_CODE: code,
          AA_FROM_YMD: ymd, AA_TO_YMD: ymd,
        }),
      ),
    ]);
    const meals = toMeals(mealRows).map((m) => ({ ...m, dishes: markConflicts(m.dishes, []) }));
    const lessons = toLessons(ttRows)
      .filter((l) => l.date === date)
      .sort((a, b) => a.period - b.period);
    return c.json({
      school: { name: school.SCHUL_NM ?? "", kind },
      date,
      meals,
      lessons,
      schedule: toSchedule(schedRows, grade),
    });
  });

  return r;
}

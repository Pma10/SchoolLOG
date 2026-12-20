import { z } from "zod";
import type { AppDeps } from "./app";
import { markConflicts, type Dish } from "./domain/allergy";
import { toMeals, type Meal } from "./domain/meal";
import { toSchedule, type SchoolEvent } from "./domain/schedule";
import { toLessons } from "./domain/timetable";
import { TTL, cached } from "./neis/cache";
import { timetableEndpoint } from "./neis/client";
import { kstNow } from "./push/scheduler";
import { compact } from "./routes/range";

export const publicParams = z.object({
  office: z.string().trim().regex(/^[A-Za-z0-9]{2,10}$/, "학교 지역 코드가 올바르지 않아요"),
  code: z.string().trim().regex(/^[A-Za-z0-9]{1,10}$/, "학교 코드가 올바르지 않아요"),
  grade: z.coerce.number().int().min(1).max(6),
  classNm: z.string().trim().regex(/^\d{1,3}$/, "반은 숫자예요"),
});

export type PublicMeal = Omit<Meal, "dishes"> & { dishes: (Dish & { conflict: boolean })[] };

export type PublicTodayData = {
  school: { name: string; kind: string };
  date: string;
  meals: PublicMeal[];
  lessons: { date: string; period: number; subject: string }[];
  schedule: SchoolEvent[];
};

export type PublicTodayParams = { office: string; code: string; grade: number; classNm: string; date?: string };

/** 로그인 없이 보여줄 학교 공개 정보. 없는 학교면 null. */
export async function getPublicToday(deps: AppDeps, p: PublicTodayParams): Promise<PublicTodayData | null> {
  const { db, neis } = deps;
  const { office, code, grade, classNm } = p;
  const info = await cached(db, `school:${office}:${code}`, TTL.school, () =>
    neis("schoolInfo", { ATPT_OFCDC_SC_CODE: office, SD_SCHUL_CODE: code }),
  );
  const school = info[0];
  if (!school) return null;
  const kind = school.SCHUL_KND_SC_NM ?? "고등학교";
  const endpoint = timetableEndpoint(kind);
  const date = p.date ?? kstNow(new Date()).date;
  const ymd = compact(date);
  const [mealRows, ttRows, schedRows] = await Promise.all([
    cached(db, `meal:${office}:${code}:${date}:${date}`, TTL.meal, () =>
      neis("mealServiceDietInfo", {
        ATPT_OFCDC_SC_CODE: office, SD_SCHUL_CODE: code,
        MLSV_FROM_YMD: ymd, MLSV_TO_YMD: ymd,
      }),
    ),
    cached(db, `tt:${endpoint}:${office}:${code}:${grade}:${classNm}:${date}:${date}`, TTL.timetable, () =>
      neis(endpoint, {
        ATPT_OFCDC_SC_CODE: office, SD_SCHUL_CODE: code,
        GRADE: String(grade), CLASS_NM: classNm,
        TI_FROM_YMD: ymd, TI_TO_YMD: ymd,
      }),
    ),
    cached(db, `sched:${office}:${code}:${date}:${date}`, TTL.meal, () =>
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
  return {
    school: { name: school.SCHUL_NM ?? "", kind },
    date,
    meals,
    lessons,
    schedule: toSchedule(schedRows, grade),
  };
}

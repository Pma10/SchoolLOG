import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app";
import { markConflicts } from "../domain/allergy";
import { toMeals } from "../domain/meal";
import { toSchedule } from "../domain/schedule";
import { applyOverrides, toLessons } from "../domain/timetable";
import { TTL, cached } from "../neis/cache";
import { timetableEndpoint } from "../neis/client";
import { requireOwner, type Env } from "../owner";
import { compact, parseRange } from "./range";

export function lookupRoutes(deps: AppDeps) {
  const { db, neis } = deps;
  const r = new Hono<Env>();
  r.use("/meals", requireOwner(deps));
  r.use("/timetable", requireOwner(deps));
  r.use("/timetable/*", requireOwner(deps));
  r.use("/schedule", requireOwner(deps));

  r.get("/meals", async (c) => {
    const owner = c.get("owner");
    if (!owner.school) return c.json({ error: "학교를 먼저 선택해주세요" }, 409);
    const { from, to } = parseRange(c.req.query());
    const { office, code } = owner.school;
    const params = {
      ATPT_OFCDC_SC_CODE: office,
      SD_SCHUL_CODE: code,
      MLSV_FROM_YMD: compact(from),
      MLSV_TO_YMD: compact(to),
    };
    const rows = await cached(db, `meal:${office}:${code}:${from}:${to}`, TTL.meal, () =>
      neis("mealServiceDietInfo", params),
    );
    return c.json(
      toMeals(rows).map((m) => ({ ...m, dishes: markConflicts(m.dishes, owner.allergies) })),
    );
  });

  r.get("/timetable", async (c) => {
    const owner = c.get("owner");
    if (!owner.school) return c.json({ error: "학교를 먼저 선택해주세요" }, 409);
    if (!owner.grade || !owner.classNm) return c.json({ error: "학년과 반을 먼저 선택해주세요" }, 409);
    const { from, to } = parseRange(c.req.query());
    const { office, code, kind } = owner.school;
    const endpoint = timetableEndpoint(kind);
    const params = {
      ATPT_OFCDC_SC_CODE: office,
      SD_SCHUL_CODE: code,
      GRADE: String(owner.grade),
      CLASS_NM: owner.classNm,
      TI_FROM_YMD: compact(from),
      TI_TO_YMD: compact(to),
    };
    const rows = await cached(
      db,
      `tt:${endpoint}:${office}:${code}:${owner.grade}:${owner.classNm}:${from}:${to}`,
      TTL.timetable,
      () => neis(endpoint, params),
    );
    const { rows: ov } = await db.query(
      "select weekday, period, subject from timetable_overrides where owner_id = $1",
      [owner.id],
    );
    const lessons = applyOverrides(toLessons(rows), ov).sort(
      (a, b) => a.date.localeCompare(b.date) || a.period - b.period,
    );
    return c.json(lessons);
  });

  r.get("/schedule", async (c) => {
    const owner = c.get("owner");
    if (!owner.school) return c.json({ error: "학교를 먼저 선택해주세요" }, 409);
    const { from, to } = parseRange(c.req.query());
    const { office, code } = owner.school;
    const rows = await cached(db, `sched:${office}:${code}:${from}:${to}`, TTL.meal, () =>
      neis("SchoolSchedule", {
        ATPT_OFCDC_SC_CODE: office,
        SD_SCHUL_CODE: code,
        AA_FROM_YMD: compact(from),
        AA_TO_YMD: compact(to),
      }),
    );
    return c.json(toSchedule(rows, owner.grade));
  });

  r.put("/timetable/overrides", async (c) => {
    const o = z
      .object({
        weekday: z.number().int().min(1).max(5),
        period: z.number().int().min(1).max(10),
        subject: z.string().trim().min(1).max(30).nullable(),
      })
      .parse(await c.req.json());
    const id = c.get("owner").id;
    if (o.subject === null) {
      await db.query("delete from timetable_overrides where owner_id=$1 and weekday=$2 and period=$3", [id, o.weekday, o.period]);
    } else {
      await db.query(
        `insert into timetable_overrides(owner_id, weekday, period, subject) values ($1,$2,$3,$4)
         on conflict (owner_id, weekday, period) do update set subject = excluded.subject`,
        [id, o.weekday, o.period, o.subject],
      );
    }
    return c.json({ ok: true });
  });

  return r;
}

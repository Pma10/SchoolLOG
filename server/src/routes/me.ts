import { Hono } from "hono";
import { deleteCookie } from "hono/cookie";
import { z } from "zod";
import type { AppDeps } from "../app";
import { findOwner, requireOwner, rowToOwner, setSid, sidOf, type Env } from "../owner";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "시각은 HH:MM 형식이에요");

const patchSchema = z
  .object({
    school: z
      .object({ office: z.string(), code: z.string(), name: z.string(), kind: z.string() })
      .nullable(),
    grade: z.number().int().min(1).max(6).nullable(),
    classNm: z.string().min(1).max(10).nullable(),
    allergies: z.array(z.number().int().min(1).max(18)),
    allergyHide: z.boolean(),
    ttAlert: z.boolean(),
    mealTime: hhmm.nullable(),
    remindTime: hhmm,
    teachers: z
      .record(z.string().min(1).max(30), z.string().trim().max(20))
      .refine((t) => Object.keys(t).length <= 100, "선생님 이름은 100과목까지 저장할 수 있어요"),
  })
  .partial()
  .strict();

export function meRoutes(deps: AppDeps) {
  const r = new Hono<Env>();

  r.post("/session", async (c) => {
    const existing = await findOwner(deps, sidOf(c));
    if (existing) return c.json({ id: existing.id });
    const { rows } = await deps.db.query("insert into owners default values returning id");
    setSid(c, deps, rows[0].id);
    return c.json({ id: rows[0].id });
  });

  r.get("/me", requireOwner(deps), (c) => c.json(c.get("owner")));

  // 탈퇴: 일정·시간표 수정·알림 구독·발송 기록은 외래키 cascade로 함께 지워진다
  r.delete("/me", requireOwner(deps), async (c) => {
    await deps.db.query("delete from owners where id = $1", [c.get("owner").id]);
    deleteCookie(c, "sid", { path: "/" });
    return c.json({ ok: true });
  });

  r.patch("/me", requireOwner(deps), async (c) => {
    const body = patchSchema.parse(await c.req.json());
    const sets: [string, unknown][] = [];
    if ("school" in body) {
      const s = body.school;
      sets.push(["school_office", s?.office ?? null], ["school_code", s?.code ?? null],
        ["school_name", s?.name ?? null], ["school_kind", s?.kind ?? null]);
    }
    if ("grade" in body) sets.push(["grade", body.grade]);
    if ("classNm" in body) sets.push(["class_nm", body.classNm]);
    if (body.allergies) sets.push(["allergies", [...new Set(body.allergies)].sort((a, b) => a - b)]);
    if ("allergyHide" in body) sets.push(["allergy_hide", body.allergyHide]);
    if ("ttAlert" in body) sets.push(["tt_alert", body.ttAlert]);
    if ("mealTime" in body) sets.push(["meal_time", body.mealTime]);
    if (body.remindTime) sets.push(["remind_time", body.remindTime]);
    // 빈 이름은 지운 것
    if (body.teachers) sets.push(["teachers", JSON.stringify(Object.fromEntries(Object.entries(body.teachers).filter(([, name]) => name)))]);

    const id = c.get("owner").id;
    if (!sets.length) return c.json(c.get("owner"));
    const { rows } = await deps.db.query(
      `update owners set ${sets.map(([col], i) => `${col} = $${i + 2}`).join(", ")} where id = $1 returning *`,
      [id, ...sets.map(([, v]) => v)],
    );
    return c.json(rowToOwner(rows[0]));
  });

  return r;
}

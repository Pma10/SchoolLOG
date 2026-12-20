import { Hono } from "hono";
import { deleteCookie } from "hono/cookie";
import { z } from "zod";
import type { AppDeps } from "../app";
import { checkCode, sendChangeCode } from "../email-code";
import { requireOwner, rowToOwner, type Env } from "../owner";
import { rateLimit } from "../ratelimit";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "시각은 HH:MM 형식이에요");
const email = z.string().trim().toLowerCase().pipe(z.string().email("이메일 주소를 확인해 주세요").max(254));
const code = z.string().trim().regex(/^\d{6}$/, "인증번호 6자리를 입력해 주세요");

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
    weatherAlert: z.boolean(),
    scheduleAlert: z.boolean(),
    briefTime: hhmm.nullable(),
    mealTime: hhmm.nullable(),
    remindTime: hhmm,
    periodStart: hhmm,
    teachers: z
      .record(z.string().min(1).max(30), z.string().trim().max(20))
      .refine((t) => Object.keys(t).length <= 100, "선생님 이름은 100과목까지 저장할 수 있어요"),
  })
  .partial()
  .strict();

export function meRoutes(deps: AppDeps) {
  const r = new Hono<Env>();

  r.get("/me", requireOwner(deps), (c) => c.json(c.get("owner")));

  // 탈퇴: 일정·시간표 수정·알림 구독·발송 기록·로그인 세션은 외래키 cascade로 함께 지워진다
  r.delete("/me", requireOwner(deps), async (c) => {
    await deps.db.query("delete from owners where id = $1", [c.get("owner").id]);
    deleteCookie(c, "sid", { path: "/" });
    return c.json({ ok: true });
  });

  r.patch("/me", requireOwner(deps), async (c) => {
    const body = patchSchema.parse(await c.req.json());
    const kind = "school" in body ? body.school?.kind : c.get("owner").school?.kind;
    if (body.grade && kind && kind !== "초등학교" && kind !== "특수학교" && body.grade > 3) {
      return c.json({ error: "학년이 올바르지 않아요" }, 400);
    }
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
    if ("weatherAlert" in body) sets.push(["weather_alert", body.weatherAlert]);
    if ("scheduleAlert" in body) sets.push(["schedule_alert", body.scheduleAlert]);
    if ("briefTime" in body) sets.push(["brief_time", body.briefTime]);
    if ("mealTime" in body) sets.push(["meal_time", body.mealTime]);
    if (body.remindTime) sets.push(["remind_time", body.remindTime]);
    if (body.periodStart) sets.push(["period_start", body.periodStart]);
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

  r.post("/me/email/code", requireOwner(deps), rateLimit(10, 60_000), rateLimit(60, 3_600_000), async (c) => {
    const body = z.object({ email }).parse(await c.req.json());
    const owner = c.get("owner");
    if (body.email === owner.email) return c.json({ error: "지금 쓰고 있는 이메일이에요" }, 409);
    const taken = (await deps.db.query("select 1 from owners where email = $1 and id <> $2", [body.email, owner.id])).rowCount;
    if (taken) return c.json({ error: "이미 쓰고 있는 이메일이에요" }, 409);
    const result = await sendChangeCode(deps.db, deps.sendMail, body.email);
    if (result === "too-soon") return c.json({ error: "잠시 후 다시 요청해 주세요" }, 429);
    if (result === "failed") return c.json({ error: "메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요" }, 502);
    return c.json({ ok: true });
  });

  r.post("/me/email", requireOwner(deps), rateLimit(10, 60_000), async (c) => {
    const body = z.object({ email, code }).parse(await c.req.json());
    const owner = c.get("owner");
    if (!(await checkCode(deps.db, body.email, body.code, "email"))) return c.json({ error: "인증번호가 틀렸거나 만료됐어요" }, 400);
    try {
      const { rows } = await deps.db.query("update owners set email = $2 where id = $1 returning *", [owner.id, body.email]);
      await deps.db.query("delete from email_codes where email = $1 and purpose = 'email'", [body.email]);
      return c.json(rowToOwner(rows[0]));
    } catch (e) {
      if ((e as { code?: string }).code === "23505") return c.json({ error: "이미 쓰고 있는 이메일이에요" }, 409);
      throw e;
    }
  });

  return r;
}

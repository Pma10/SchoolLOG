import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import type { AppDeps } from "./app";

export type Owner = {
  id: string;
  googleSub: string | null;
  email: string | null;
  school: { office: string; code: string; name: string; kind: string } | null;
  grade: number | null;
  classNm: string | null;
  allergies: number[];
  allergyHide: boolean;
  mealTime: string | null;
  remindTime: string;
  ttAlert: boolean; // 시간표 변동 알림
  teachers: Record<string, string>; // 과목 → 선생님
};

export type Env = { Variables: { owner: Owner } };

type Row = Record<string, any>;

export const rowToOwner = (r: Row): Owner => ({
  id: r.id,
  googleSub: r.google_sub,
  email: r.email,
  school: r.school_code
    ? { office: r.school_office, code: r.school_code, name: r.school_name, kind: r.school_kind }
    : null,
  grade: r.grade,
  classNm: r.class_nm,
  allergies: r.allergies,
  allergyHide: r.allergy_hide,
  mealTime: r.meal_time,
  remindTime: r.remind_time,
  ttAlert: r.tt_alert,
  teachers: r.teachers,
});

const isUuid = (s: string | undefined): s is string => z.string().uuid().safeParse(s).success;

export async function findOwner(deps: AppDeps, id: string | undefined): Promise<Owner | null> {
  if (!isUuid(id)) return null;
  const { rows } = await deps.db.query("select * from owners where id = $1", [id]);
  return rows[0] ? rowToOwner(rows[0]) : null;
}

export function setSid(c: Context, deps: AppDeps, id: string) {
  setCookie(c, "sid", id, {
    httpOnly: true,
    sameSite: "Lax",
    secure: deps.secureCookie,
    maxAge: 400 * 24 * 3600,
    path: "/",
  });
}

export const sidOf = (c: Context) => getCookie(c, "sid");

export const requireOwner =
  (deps: AppDeps): MiddlewareHandler<Env> =>
  async (c, next) => {
    const owner = await findOwner(deps, sidOf(c));
    if (!owner) return c.json({ error: "세션이 없어요" }, 401);
    c.set("owner", owner);
    await next();
  };

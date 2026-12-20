import { createHash, randomBytes } from "node:crypto";
import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppDeps } from "./app";

export type Owner = {
  id: string;
  username: string | null;
  googleSub: string | null;
  email: string | null;
  school: { office: string; code: string; name: string; kind: string } | null;
  grade: number | null;
  classNm: string | null;
  allergies: number[];
  allergyHide: boolean;
  mealTime: string | null;
  remindTime: string;
  periodStart: string;
  ttAlert: boolean; // 시간표 변동 알림
  weatherAlert: boolean; // 비·미세먼지 알림
  scheduleAlert: boolean; // 학사일정 알림
  briefTime: string | null; // 아침 브리핑 시각
  teachers: Record<string, string>; // 과목 → 선생님
};

export type Env = { Variables: { owner: Owner } };

type Row = Record<string, any>;

export const rowToOwner = (r: Row): Owner => ({
  id: r.id,
  username: r.username,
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
  periodStart: r.period_start,
  ttAlert: r.tt_alert,
  weatherAlert: r.weather_alert,
  scheduleAlert: r.schedule_alert,
  briefTime: r.brief_time,
  teachers: r.teachers,
});

const SESSION_DAYS = 180;
// 쿠키에는 임의의 토큰, DB에는 그 해시만 둔다. DB가 새어도 로그인할 수 없다
const hashed = (token: string) => createHash("sha256").update(token).digest("hex");

export async function startSession(c: Context, deps: AppDeps, ownerId: string) {
  const token = randomBytes(32).toString("base64url");
  await deps.db.query("delete from sessions where expires_at < now()");
  await deps.db.query(
    "insert into sessions(token_hash, owner_id, expires_at) values ($1, $2, now() + make_interval(days => $3))",
    [hashed(token), ownerId, SESSION_DAYS],
  );
  setCookie(c, "sid", token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: deps.secureCookie,
    maxAge: SESSION_DAYS * 24 * 3600,
    path: "/",
  });
}

export async function endSession(c: Context, deps: AppDeps) {
  const token = getCookie(c, "sid");
  if (token) await deps.db.query("delete from sessions where token_hash = $1", [hashed(token)]);
  deleteCookie(c, "sid", { path: "/" });
}

async function findOwner(deps: AppDeps, token: string | undefined): Promise<Owner | null> {
  if (!token) return null;
  const { rows } = await deps.db.query(
    "select o.* from sessions s join owners o on o.id = s.owner_id where s.token_hash = $1 and s.expires_at > now()",
    [hashed(token)],
  );
  return rows[0] ? rowToOwner(rows[0]) : null;
}

export const requireOwner =
  (deps: AppDeps): MiddlewareHandler<Env> =>
  async (c, next) => {
    const owner = await findOwner(deps, getCookie(c, "sid"));
    if (!owner) return c.json({ error: "로그인이 필요해요" }, 401);
    c.set("owner", owner);
    await next();
  };

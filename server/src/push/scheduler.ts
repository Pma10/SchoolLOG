import type { Pool } from "../db";
import { markConflicts } from "../domain/allergy";
import { toMeals } from "../domain/meal";
import { TTL, cached, purgeCache } from "../neis/cache";
import type { NeisFetcher } from "../neis/types";
import { toEvent } from "../routes/events";
import { eventMessage, mealMessage } from "./messages";
import { CHECK_TIMES, watchTimetables } from "./timetable-watch";
import type { Payload, PushSub, Sender } from "./send";

type Deps = { db: Pool; neis: NeisFetcher; send: Sender };

/** 서버 TZ와 상관없이 KST 날짜·시각. */
export function kstNow(now: Date): { date: string; hhmm: string } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, hhmm: `${p.hour}:${p.minute}` };
}

/** (owner, kind, key, 날짜) 최초 1회만 true. 중복 발송 방지. */
async function claim(db: Pool, ownerId: string, kind: string, key: string, date: string) {
  const r = await db.query(
    "insert into sent_log(owner_id, kind, key, sent_on) values ($1,$2,$3,$4) on conflict do nothing",
    [ownerId, kind, key, date],
  );
  return r.rowCount === 1;
}

export async function sendAll({ db, send }: Deps, ownerId: string, payload: Payload) {
  const { rows } = await db.query("select endpoint, keys from push_subs where owner_id = $1", [ownerId]);
  for (const s of rows as PushSub[]) {
    try {
      if ((await send(s, payload)) === "gone") await db.query("delete from push_subs where endpoint = $1", [s.endpoint]);
    } catch (e) {
      console.error("push failed", s.endpoint, e);
    }
  }
}

const HAS_SUB = "exists (select 1 from push_subs p where p.owner_id = o.id)";

export async function tick(now: Date, deps: Deps): Promise<void> {
  const { db, neis } = deps;
  const { date, hhmm } = kstNow(now);

  const meals = await db.query(
    `select * from owners o where meal_time = $1 and school_code is not null and ${HAS_SUB}`,
    [hhmm],
  );
  for (const o of meals.rows) {
    try {
      const ymd = date.replaceAll("-", "");
      const rows = await cached(db, `meal:${o.school_office}:${o.school_code}:${date}:${date}`, TTL.meal, () =>
        neis("mealServiceDietInfo", {
          ATPT_OFCDC_SC_CODE: o.school_office, SD_SCHUL_CODE: o.school_code,
          MLSV_FROM_YMD: ymd, MLSV_TO_YMD: ymd,
        }),
      );
      const lunch = toMeals(rows).find((m) => m.mealType === 2 && m.date === date);
      const msg = lunch && mealMessage(markConflicts(lunch.dishes, o.allergies));
      if (msg && (await claim(db, o.id, "meal", "lunch", date))) await sendAll(deps, o.id, { ...msg, url: "/meals" });
    } catch (e) {
      console.error("meal push failed", o.id, e);
    }
  }

  const events = await db.query(
    `select e.*, e.remind_days_before as days from events e join owners o on o.id = e.owner_id
     where o.remind_time = $1 and e.remind_days_before is not null
       and e.date - e.remind_days_before = $2::date and ${HAS_SUB}`,
    [hhmm, date],
  );
  for (const r of events.rows) {
    try {
      if (await claim(db, r.owner_id, "event", r.id, date)) {
        await sendAll(deps, r.owner_id, { ...eventMessage(toEvent(r), r.days), url: "/calendar" });
      }
    } catch (e) {
      console.error("event push failed", r.id, e);
    }
  }
}

/** shortcut: 서버 1대 가정. 20초마다 돌려 분 경계를 놓치지 않고, 중복은 sent_log가 막는다. 여러 대면 작업 분배가 필요. */
export function startScheduler(deps: Deps, intervalMs = 20_000) {
  setInterval(() => purgeCache(deps.db).catch((e) => console.error("purge failed", e)), 3600e3);
  let watched = ""; // 같은 시각에 시간표를 두 번 조회하지 않게
  return setInterval(() => {
    const now = new Date();
    tick(now, deps).catch((e) => console.error("tick failed", e));
    const { date, hhmm } = kstNow(now);
    if (CHECK_TIMES.includes(hhmm) && watched !== date + hhmm) {
      watched = date + hhmm;
      watchTimetables(now, deps).catch((e) => console.error("timetable watch failed", e));
    }
  }, intervalMs);
}

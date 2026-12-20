import type { Pool } from "../db";
import { markConflicts } from "../domain/allergy";
import { toMeals } from "../domain/meal";
import { toSchedule } from "../domain/schedule";
import { applyOverrides, toLessons } from "../domain/timetable";
import { TTL, cached, purgeCache } from "../neis/cache";
import { timetableEndpoint } from "../neis/client";
import type { NeisFetcher } from "../neis/types";
import { toEvent } from "../routes/events";
import { eventMessage, mealMessage } from "./messages";
import { CHECK_TIMES, watchTimetables } from "./timetable-watch";
import type { Payload, PushSub, Sender } from "./send";
import type { Weather, WeatherApi } from "../weather/open-meteo";

type Deps = { db: Pool; neis: NeisFetcher; send: Sender; weather?: WeatherApi };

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

const hourLabel = (h: number) => (h === 0 ? "밤 12시" : h < 12 ? `오전 ${h}시` : h === 12 ? "오후 12시" : `오후 ${h - 12}시`);

function weatherLine(w: Weather, hour: number): string {
  const temp = `${w.minC}°~${w.maxC}°`;
  if (w.raining) return `날씨: 지금 비가 와요 · 우산 챙기세요 (${temp})`;
  const next = w.rainHours.find((h) => h >= hour);
  if (next !== undefined) return `날씨: ${hourLabel(next)}에 비 소식 · 우산 챙기세요 (${temp})`;
  return `날씨: ${w.tempC}° (${w.minC}°~${w.maxC}°)`;
}

/** 아침 브리핑 본문: 날씨 → 급식 → 일정 → 시간표. 한 줄이 실패해도 나머지는 보낸다. */
async function briefLines(o: any, date: string, hour: number, deps: Deps): Promise<string[]> {
  const { db, neis, weather } = deps;
  const office = o.school_office;
  const code = o.school_code;
  const ymd = date.replaceAll("-", "");
  const lines: string[] = [];
  if (weather) {
    try {
      const info = await cached(db, `school:${office}:${code}`, TTL.school, () =>
        neis("schoolInfo", { ATPT_OFCDC_SC_CODE: office, SD_SCHUL_CODE: code }),
      );
      const address = info[0]?.ORG_RDNMA ?? "";
      const place = await cached(db, `geo:${address}`, TTL.geo, () => weather.geocode(address));
      if (place) {
        const key = `${place.lat.toFixed(2)}:${place.lon.toFixed(2)}`;
        const w = await cached(db, `wx:${key}`, TTL.weather, () => weather.forecast(place.lat, place.lon));
        lines.push(weatherLine(w, hour));
      }
    } catch (e) {
      console.error("brief weather failed", o.id, e);
    }
  }
  try {
    const rows = await cached(db, `meal:${office}:${code}:${date}:${date}`, TTL.meal, () =>
      neis("mealServiceDietInfo", {
        ATPT_OFCDC_SC_CODE: office, SD_SCHUL_CODE: code,
        MLSV_FROM_YMD: ymd, MLSV_TO_YMD: ymd,
      }),
    );
    const lunch = toMeals(rows).find((m) => m.mealType === 2);
    if (lunch) {
      const dishes = markConflicts(lunch.dishes, o.allergies);
      const bad = dishes.filter((d) => d.conflict).map((d) => d.name);
      const names = dishes.filter((d) => !d.conflict).map((d) => d.name);
      lines.push(`급식: ${names.slice(0, 4).join(", ")}${names.length > 4 ? ` 외 ${names.length - 4}개` : ""}`);
      if (bad.length) lines.push(`⚠ 알레르기: ${bad.join(", ")}`);
    }
  } catch (e) {
    console.error("brief meal failed", o.id, e);
  }
  try {
    const { rows } = await db.query("select * from events where owner_id = $1 and date = $2 order by created_at", [o.id, date]);
    if (rows.length) {
      const parts = rows.slice(0, 3).map((r) => `${r.kind} ${[r.subject, r.title].filter(Boolean).join(" ")}`.trim());
      lines.push(`일정: ${parts.join(" · ")}${rows.length > 3 ? ` 외 ${rows.length - 3}개` : ""}`);
    }
  } catch (e) {
    console.error("brief events failed", o.id, e);
  }
  if (o.grade && o.class_nm) {
    try {
      const endpoint = timetableEndpoint(o.school_kind);
      const rows = await cached(db, `tt:${endpoint}:${office}:${code}:${o.grade}:${o.class_nm}:${date}:${date}`, TTL.timetable, () =>
        neis(endpoint, {
          ATPT_OFCDC_SC_CODE: office, SD_SCHUL_CODE: code,
          GRADE: String(o.grade), CLASS_NM: o.class_nm,
          TI_FROM_YMD: ymd, TI_TO_YMD: ymd,
        }),
      );
      const { rows: ov } = await db.query("select weekday, period, subject from timetable_overrides where owner_id = $1", [o.id]);
      const lessons = applyOverrides(toLessons(rows), ov).filter((l) => l.date === date).sort((a, b) => a.period - b.period);
      if (lessons.length) lines.push(`시간표: ${lessons.length}교시 · ${lessons.map((l) => l.subject).join(" · ")}`);
    } catch (e) {
      console.error("brief timetable failed", o.id, e);
    }
  }
  return lines;
}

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

  const tomorrow = new Date(Date.parse(`${date}T00:00:00Z`) + 86400e3).toISOString().slice(0, 10);
  const { rows: scheduleOwners } = await db.query(
    `select * from owners o where o.remind_time = $1 and o.schedule_alert and o.school_code is not null and ${HAS_SUB}`,
    [hhmm],
  );
  for (const o of scheduleOwners) {
    try {
      const ymd = tomorrow.replaceAll("-", "");
      const rows = await cached(db, `sched:${o.school_office}:${o.school_code}:${tomorrow}:${tomorrow}`, TTL.meal, () =>
        neis("SchoolSchedule", {
          ATPT_OFCDC_SC_CODE: o.school_office, SD_SCHUL_CODE: o.school_code,
          AA_FROM_YMD: ymd, AA_TO_YMD: ymd,
        }),
      );
      const schedule = toSchedule(rows, o.grade).filter((e) => e.date === tomorrow);
      if (!schedule.length) continue;
      if (!(await claim(db, o.id, "schedule", tomorrow, date))) continue;
      await sendAll(deps, o.id, {
        title: schedule.some((e) => e.holiday) ? "내일 쉬는 날이에요" : "내일 학사일정",
        body: schedule.map((e) => e.name).join(" · "),
        url: "/calendar",
      });
    } catch (e) {
      console.error("schedule push failed", o.id, e);
    }
  }

  const { rows: briefOwners } = await db.query(
    `select * from owners o where o.brief_time = $1 and o.school_code is not null and ${HAS_SUB}`,
    [hhmm],
  );
  for (const o of briefOwners) {
    try {
      const lines = await briefLines(o, date, Number(hhmm.slice(0, 2)), deps);
      if (!lines.length) continue;
      if (await claim(db, o.id, "brief", "daily", date)) {
        await sendAll(deps, o.id, { title: "오늘의 브리핑", body: lines.join("\n"), url: "/" });
      }
    } catch (e) {
      console.error("brief push failed", o.id, e);
    }
  }
}

/** 비가 곧 올 때와 미세먼지가 나쁠 때 알린다. 같은 일은 sent_log로 날마다 한 번만. */
export async function weatherAlerts(now: Date, deps: Deps): Promise<void> {
  const { db, neis, weather } = deps;
  if (!weather) return;
  const { date, hhmm } = kstNow(now);
  const hour = Number(hhmm.slice(0, 2));
  const { rows: owners } = await db.query(
    `select * from owners o where o.weather_alert and o.school_code is not null and ${HAS_SUB}`,
  );
  for (const o of owners) {
    try {
      const info = await cached(db, `school:${o.school_office}:${o.school_code}`, TTL.school, () =>
        neis("schoolInfo", { ATPT_OFCDC_SC_CODE: o.school_office, SD_SCHUL_CODE: o.school_code }),
      );
      const address = info[0]?.ORG_RDNMA ?? "";
      const place = await cached(db, `geo:${address}`, TTL.geo, () => weather.geocode(address));
      if (!place) continue;
      const key = `${place.lat.toFixed(2)}:${place.lon.toFixed(2)}`;
      const forecast = await cached(db, `wx:${key}`, TTL.weather, () => weather.forecast(place.lat, place.lon));
      if (!forecast.raining) {
        const next = forecast.rainHours.find((h) => h >= hour && h - hour <= 1);
        if (next !== undefined && (await claim(db, o.id, "weather", "rain", date))) {
          await sendAll(deps, o.id, {
            title: "곧 비가 와요",
            body: `${hourLabel(next)}에 비가 올 것 같아요. 우산 챙기세요.`,
            url: "/",
          });
        }
      }
      if (weather.air) {
        const pm10 = await cached(db, `air:${key}`, TTL.weather, () => weather.air!(place.lat, place.lon));
        if (pm10 !== null && pm10 >= 81 && (await claim(db, o.id, "weather", "dust", date))) {
          await sendAll(deps, o.id, {
            title: "미세먼지가 나빠요",
            body: `PM10 ${pm10}㎍/㎥ · 마스크 챙기세요`,
            url: "/",
          });
        }
      }
    } catch (e) {
      console.error("weather alert failed", o.id, e);
    }
  }
}

/** shortcut: 서버 1대 가정. 20초마다 돌려 분 경계를 놓치지 않고, 중복은 sent_log가 막는다. 여러 대면 작업 분배가 필요. */
export function startScheduler(deps: Deps, intervalMs = 20_000) {
  setInterval(() => purgeCache(deps.db).catch((e) => console.error("purge failed", e)), 3600e3);
  let watched = ""; // 같은 시각에 시간표를 두 번 조회하지 않게
  let weatherAt = 0;
  return setInterval(() => {
    const now = new Date();
    tick(now, deps).catch((e) => console.error("tick failed", e));
    if (deps.weather && now.getTime() - weatherAt >= 30 * 60e3) {
      weatherAt = now.getTime();
      weatherAlerts(now, deps).catch((e) => console.error("weather alert failed", e));
    }
    const { date, hhmm } = kstNow(now);
    if (CHECK_TIMES.includes(hhmm) && watched !== date + hhmm) {
      watched = date + hhmm;
      watchTimetables(now, deps).catch((e) => console.error("timetable watch failed", e));
    }
  }, intervalMs);
}

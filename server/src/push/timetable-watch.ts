import type { Pool } from "../db";
import { toLessons, type Lesson } from "../domain/timetable";
import { timetableEndpoint } from "../neis/client";
import type { NeisFetcher } from "../neis/types";
import { compact } from "../routes/range";
import { kstNow, sendAll } from "./scheduler";
import type { Sender } from "./send";

type Deps = { db: Pool; neis: NeisFetcher; send: Sender };
type Periods = Record<string, string>; // 교시 → 과목
type Change = { date: string; period: number; from: string; to: string };

export const CHECK_TIMES = ["07:00", "12:00", "18:00"];

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const dayLabel = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}(${"일월화수목금토"[weekday(date)]})`;

/** 선택과목처럼 한 교시에 여러 줄이 올 수 있어, 순서와 상관없이 합쳐 둔다. */
function periodsByDate(lessons: Lesson[]): Map<string, Periods> {
  const sets = new Map<string, Map<number, Set<string>>>();
  for (const l of lessons) {
    const day = sets.get(l.date) ?? new Map<number, Set<string>>();
    sets.set(l.date, day.set(l.period, (day.get(l.period) ?? new Set()).add(l.subject)));
  }
  return new Map([...sets].map(([date, day]) => [date, Object.fromEntries([...day].map(([p, s]) => [p, [...s].sort().join("/")]))]));
}

const diff = (date: string, before: Periods, after: Periods): Change[] =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .map(Number)
    .sort((a, b) => a - b)
    .filter((p) => before[p] !== after[p])
    .map((period) => ({ date, period, from: before[period] ?? "없음", to: after[period] ?? "없음" }));

function message(changes: Change[]) {
  const lines = changes.slice(0, 5).map((c) => `${dayLabel(c.date)} ${c.period}교시 ${c.from} → ${c.to}`);
  if (changes.length > 5) lines.push(`외 ${changes.length - 5}건`);
  return { title: "시간표가 바뀌었어요", body: lines.join("\n"), url: "/timetable" };
}

/** 한 반의 새 시간표를 받아, 오늘·다음 수업일에 달라진 교시를 돌려주고 기준을 갱신한다. */
async function classChanges({ db, neis }: Deps, o: any, classKey: string, today: string, includeToday: boolean) {
  const rows = await neis(timetableEndpoint(o.school_kind), {
    ATPT_OFCDC_SC_CODE: o.school_office, SD_SCHUL_CODE: o.school_code,
    GRADE: String(o.grade), CLASS_NM: o.class_nm,
    TI_FROM_YMD: compact(today), TI_TO_YMD: compact(addDays(today, 7)),
  });
  const current = periodsByDate(toLessons(rows));
  const next = [...current.keys()].filter((d) => d > today).sort()[0];
  const watched = new Set([next, includeToday ? today : ""]);

  const changes: Change[] = [];
  for (const [date, periods] of [...current].sort(([a], [b]) => a.localeCompare(b))) {
    const before = (await db.query("select periods from tt_snapshot where class_key = $1 and date = $2", [classKey, date])).rows[0]?.periods;
    const found = before && watched.has(date) ? diff(date, before, periods) : [];
    changes.push(...found);
    if (!before || found.length) {
      await db.query(
        `insert into tt_snapshot(class_key, date, periods) values ($1,$2,$3)
         on conflict (class_key, date) do update set periods = excluded.periods`,
        [classKey, date, JSON.stringify(periods)],
      );
    }
  }
  return changes;
}

/** 알림을 켠 사람들의 반을 반마다 한 번씩 확인해, 바뀐 교시를 알린다. */
export async function watchTimetables(now: Date, deps: Deps): Promise<void> {
  const { db } = deps;
  const { date: today, hhmm } = kstNow(now);
  await db.query("delete from tt_snapshot where date < $1", [today]);

  const { rows: owners } = await db.query(
    `select * from owners o where tt_alert and school_code is not null and grade is not null and class_nm is not null
       and exists (select 1 from push_subs p where p.owner_id = o.id)`,
  );
  const classes = new Map<string, any[]>();
  for (const o of owners) {
    const key = `${timetableEndpoint(o.school_kind)}:${o.school_office}:${o.school_code}:${o.grade}:${o.class_nm}`;
    classes.set(key, [...(classes.get(key) ?? []), o]);
  }

  for (const [classKey, members] of classes) {
    try {
      const changes = await classChanges(deps, members[0], classKey, today, hhmm < "16:00");
      if (!changes.length) continue;
      // 알림을 눌렀을 때 예전 시간표가 보이지 않게 화면용 캐시를 비운다
      await db.query("delete from neis_cache where starts_with(key, $1)", [`tt:${classKey}:`]);
      for (const o of members) {
        const { rows: edited } = await db.query("select weekday, period from timetable_overrides where owner_id = $1", [o.id]);
        const mine = changes.filter((c) => !edited.some((e) => e.weekday === weekday(c.date) && e.period === c.period));
        if (mine.length) await sendAll(deps, o.id, message(mine));
      }
    } catch (e) {
      console.error("timetable watch failed", classKey, e);
    }
  }
}

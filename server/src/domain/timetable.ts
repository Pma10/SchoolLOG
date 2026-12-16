import type { NeisRow } from "../neis/types";
import { ymd } from "./meal";

export type Lesson = { date: string; period: number; subject: string };
export type Override = { weekday: number; period: number; subject: string };

export const toLessons = (rows: NeisRow[]): Lesson[] =>
  rows.map((r) => ({
    date: ymd(r.ALL_TI_YMD ?? ""),
    period: Number(r.PERIO),
    subject: r.ITRT_CNTNT ?? "",
  }));

/** weekday는 Date.getDay() 기준(0=일). */
export function applyOverrides(
  lessons: Lesson[],
  overrides: Override[],
): (Lesson & { overridden: boolean })[] {
  return lessons.map((l) => {
    const [y, m, d] = l.date.split("-").map(Number);
    const weekday = new Date(y!, m! - 1, d!).getDay();
    const o = overrides.find((x) => x.weekday === weekday && x.period === l.period);
    return o ? { ...l, subject: o.subject, overridden: true } : { ...l, overridden: false };
  });
}

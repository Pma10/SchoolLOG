import type { NeisRow } from "../neis/types";
import { ymd } from "./meal";

export type SchoolEvent = { date: string; name: string; holiday: boolean };

const GRADE_FLAG = ["ONE", "TW", "THREE", "FR", "FIV", "SIX"];

/** 내 학년의 학사일정만, 날짜순·중복 없이. 매주 나오는 토요휴업일은 뺀다. */
export function toSchedule(rows: NeisRow[], grade: number | null): SchoolEvent[] {
  const flag = grade ? `${GRADE_FLAG[grade - 1]}_GRADE_EVENT_YN` : null;
  const out = new Map<string, SchoolEvent>();
  for (const r of rows) {
    const name = r.EVENT_NM?.trim();
    if (!name || name === "토요휴업일" || (flag && r[flag] === "N")) continue;
    const date = ymd(r.AA_YMD ?? "");
    out.set(date + name, { date, name, holiday: r.SBTR_DD_SC_NM === "휴업일" || r.SBTR_DD_SC_NM === "공휴일" });
  }
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date));
}

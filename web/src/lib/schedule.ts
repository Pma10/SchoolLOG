import type { SchoolEvent } from "../types";
import { addDays, parseYmd, toYmd } from "./dates";

export type Run = { from: string; to: string; name: string; holiday: boolean };

/** 날짜순 학사일정에서 하루씩 이어지는 같은 이름(방학 등)을 기간 하나로 묶는다. */
export function groupRuns(events: SchoolEvent[]): Run[] {
  const runs: Run[] = [];
  for (const { date, name, holiday } of events) {
    const prev = runs.find((r) => r.name === name && toYmd(addDays(parseYmd(r.to), 1)) === date);
    if (prev) prev.to = date;
    else runs.push({ from: date, to: date, name, holiday });
  }
  return runs;
}

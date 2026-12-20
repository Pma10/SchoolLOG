import type { Lesson } from "../types";

export const DEFAULT_START = "08:40";
const CLASS = 50;
const GAP = 10;
const LUNCH_EXTRA = 50 - GAP; // 4교시 뒤 점심 50분

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h! * 60 + m!;
};

/** n교시 수업이 시작·끝나는 시각(자정부터 분). shortcut: 학교마다 다른 시각표는 1교시 시작 시각만 맞춘다 */
export function periodSpan(period: number, start = DEFAULT_START): { from: number; to: number } {
  const from = toMin(start) + (period - 1) * (CLASS + GAP) + (period > 4 ? LUNCH_EXTRA : 0);
  return { from, to: from + CLASS };
}

/** 지금 수업 중인 교시와 남은 분(올림). 쉬는 시간이거나 그 교시 수업이 없으면 null. */
export function currentLesson(lessons: Lesson[], now: Date, start = DEFAULT_START): { period: number; left: number } | null {
  const mins = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  for (const l of lessons) {
    const { from, to } = periodSpan(l.period, start);
    if (mins >= from && mins < to) return { period: l.period, left: Math.ceil(to - mins) };
  }
  return null;
}

const pad = (n: number) => String(n).padStart(2, "0");

export const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export const toYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function parseYmd(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
}

export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = parseYmd(from); toYmd(d) <= to; d = addDays(d, 1)) out.push(toYmd(d));
  return out;
}

/** 월~금. 토·일이면 다음 주를 보여준다. */
export function weekRange(d: Date): { from: string; to: string } {
  const dow = d.getDay();
  const mon = addDays(d, dow === 0 ? 1 : dow === 6 ? 2 : 1 - dow);
  return { from: toYmd(mon), to: toYmd(addDays(mon, 4)) };
}

/** n(±1) 방향의 다음 평일. */
export function schoolDay(ymd: string, n: 1 | -1): string {
  let d = parseYmd(ymd);
  do d = addDays(d, n);
  while (d.getDay() === 0 || d.getDay() === 6);
  return toYmd(d);
}

/** 첫 화면에 보여줄 날짜. 18시가 지나면 오늘 일정이 끝난 것으로 보고 다음 등교일을 보여준다. */
export function homeDate(now: Date): string {
  const today = toYmd(now);
  return now.getHours() >= 18 ? schoolDay(today, 1) : today;
}

/** "오늘", "내일", 그 밖에는 "월요일"처럼 요일 이름. */
export function dayLabel(date: string, now: Date): string {
  if (date === toYmd(now)) return "오늘";
  if (date === toYmd(addDays(now, 1))) return "내일";
  return `${WEEKDAYS[parseYmd(date).getDay()]}요일`;
}

/** 그 달을 덮는 일~토 주 단위 그리드 범위. */
export function monthGridRange(d: Date): { from: string; to: string } {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return { from: toYmd(addDays(first, -first.getDay())), to: toYmd(addDays(last, 6 - last.getDay())) };
}

export const koDate = (d: Date) => `${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEKDAYS[d.getDay()]}요일`;

/** "오늘", "내일", "어제", "D-9", "3일 전" */
export function relativeDay(date: string, today: string): string {
  const n = Math.round((parseYmd(date).getTime() - parseYmd(today).getTime()) / 864e5);
  if (n === 0) return "오늘";
  if (Math.abs(n) === 1) return n > 0 ? "내일" : "어제";
  return n > 0 ? `D-${n}` : `${-n}일 전`;
}

import type { Event } from "../types";
import { addDays, parseYmd, toYmd } from "./dates";

const compact = (s: string) => s.replaceAll("-", "");

/** 내용이 채워진 구글 캘린더 "일정 추가" 화면 주소. 종일 일정이다. */
export function gcalUrl(e: Event): string {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: `[${e.kind}] ${[e.subject, e.title].filter(Boolean).join(" ")}`,
    dates: `${compact(e.date)}/${compact(toYmd(addDays(parseYmd(e.date), 1)))}`,
    details: e.memo,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

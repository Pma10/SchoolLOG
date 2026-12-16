import { describe, expect, it } from "vitest";
import { gcalUrl } from "./gcal";

const event = { id: "1", date: "2026-12-31", kind: "수행평가" as const, subject: "수학", title: "서술형 & 발표", memo: "3단원", remindDaysBefore: 1 };

describe("gcalUrl", () => {
  it("종일 일정(끝 날짜는 다음 날)과 제목·메모를 담은 구글 캘린더 주소", () => {
    const url = new URL(gcalUrl(event));
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      action: "TEMPLATE",
      text: "[수행평가] 수학 서술형 & 발표",
      dates: "20261231/20270101",
      details: "3단원",
    });
  });
});

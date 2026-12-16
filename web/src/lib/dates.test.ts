import { describe, expect, it } from "vitest";
import { addDays, dayLabel, eachDay, homeDate, monthGridRange, parseYmd, toYmd, weekRange } from "./dates";

describe("dates", () => {
  it("toYmd/parseYmd는 로컬 날짜로 왕복한다", () => {
    expect(toYmd(new Date(2026, 11, 6))).toBe("2026-12-06");
    expect(toYmd(parseYmd("2026-12-06"))).toBe("2026-12-06");
  });

  it("addDays는 월·연 경계를 넘는다", () => {
    expect(toYmd(addDays(new Date(2026, 11, 30), 3))).toBe("2027-01-02");
    expect(toYmd(addDays(new Date(2026, 2, 1), -1))).toBe("2026-02-28");
  });

  it("weekRange는 월~금", () => {
    expect(weekRange(new Date(2026, 11, 16))).toEqual({ from: "2026-12-14", to: "2026-12-18" });
    expect(weekRange(new Date(2026, 11, 14))).toEqual({ from: "2026-12-14", to: "2026-12-18" });
  });

  it("weekRange는 주말이면 다음 주를 보여준다", () => {
    expect(weekRange(new Date(2026, 11, 19))).toEqual({ from: "2026-12-21", to: "2026-12-25" });
    expect(weekRange(new Date(2026, 11, 20))).toEqual({ from: "2026-12-21", to: "2026-12-25" });
  });

  it("monthGridRange는 일~토 주 단위로 월을 덮고 45일 이내", () => {
    const r = monthGridRange(new Date(2026, 11, 16));
    expect(r).toEqual({ from: "2026-11-29", to: "2027-01-02" });
    expect(eachDay(r.from, r.to).length).toBeLessThanOrEqual(45);
    expect(eachDay(r.from, r.to).length % 7).toBe(0);
  });

  it("5주·6주 달도 45일 이내", () => {
    for (let m = 0; m < 12; m++) {
      const r = monthGridRange(new Date(2026, m, 1));
      expect(eachDay(r.from, r.to).length).toBeLessThanOrEqual(42);
    }
  });

  it("homeDate는 18시 전에는 오늘, 이후에는 다음 등교일", () => {
    expect(homeDate(new Date(2026, 11, 16, 17, 59))).toBe("2026-12-16");
    expect(homeDate(new Date(2026, 11, 16, 18, 0))).toBe("2026-12-17");
    expect(homeDate(new Date(2026, 11, 18, 18, 0))).toBe("2026-12-21"); // 금요일 저녁 → 월요일
    expect(homeDate(new Date(2026, 11, 19, 18, 0))).toBe("2026-12-21"); // 토요일 저녁 → 월요일
  });

  it("dayLabel은 오늘·내일, 그 밖에는 요일 이름", () => {
    const fri = new Date(2026, 11, 18, 18, 0);
    expect(dayLabel("2026-12-18", fri)).toBe("오늘");
    expect(dayLabel("2026-12-19", fri)).toBe("내일");
    expect(dayLabel("2026-12-21", fri)).toBe("월요일");
  });
});

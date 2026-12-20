import { describe, expect, it } from "vitest";
import { currentLesson, periodSpan } from "./bell";

const at = (h: number, m: number) => new Date(2026, 11, 16, h, m);
const lessons = (...periods: number[]) =>
  periods.map((period) => ({ date: "2026-12-16", period, subject: "과목" + period, overridden: false }));

describe("교시 시각", () => {
  it("50분 수업, 10분 쉬는 시간, 4교시 뒤 점심 50분", () => {
    expect(periodSpan(1)).toEqual({ from: 520, to: 570 }); // 08:40~09:30
    expect(periodSpan(4)).toEqual({ from: 700, to: 750 }); // 11:40~12:30
    expect(periodSpan(5)).toEqual({ from: 800, to: 850 }); // 13:20~14:10
  });

  it("1교시 시작 시각을 바꿀 수 있다", () => {
    expect(periodSpan(1, "09:00")).toEqual({ from: 540, to: 590 });
    expect(periodSpan(5, "09:00")).toEqual({ from: 820, to: 870 });
  });
});

describe("지금 수업", () => {
  it("수업 중이면 그 교시와 남은 분", () => {
    expect(currentLesson(lessons(1, 2, 3), at(8, 50))).toEqual({ period: 1, left: 40 });
    expect(currentLesson(lessons(1, 2, 3), at(10, 25))).toEqual({ period: 2, left: 5 });
  });

  it("쉬는 시간과 점심시간에는 표시하지 않는다", () => {
    expect(currentLesson(lessons(1, 2, 3), at(9, 30))).toBeNull();
    expect(currentLesson(lessons(4, 5), at(12, 50))).toBeNull();
  });

  it("오늘 그 교시 수업이 없으면 표시하지 않는다", () => {
    expect(currentLesson(lessons(1, 2), at(15, 0))).toBeNull();
    expect(currentLesson([], at(9, 0))).toBeNull();
  });
});

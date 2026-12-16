import { describe, expect, it } from "vitest";
import { schoolDay } from "./dates";
import { swipeStep } from "./swipe";

describe("swipeStep", () => {
  it("왼쪽으로 밀면 다음, 오른쪽이면 이전", () => {
    expect([swipeStep(-80, 10), swipeStep(80, -10)]).toEqual([1, -1]);
  });
  it("짧거나 세로에 가까우면(스크롤) 무시", () => {
    expect([swipeStep(-30, 0), swipeStep(-80, 70), swipeStep(0, 0)]).toEqual([0, 0, 0]);
  });
});

describe("schoolDay", () => {
  it("다음·이전 평일로, 주말은 건너뛴다", () => {
    expect(schoolDay("2026-12-16", 1)).toBe("2026-12-17");
    expect(schoolDay("2026-12-18", 1)).toBe("2026-12-21");
    expect(schoolDay("2026-12-21", -1)).toBe("2026-12-18");
    expect(schoolDay("2026-12-19", 1)).toBe("2026-12-21");
  });
});

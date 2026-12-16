import { describe, expect, it } from "vitest";
import { relativeDay } from "./dates";

describe("relativeDay", () => {
  it("오늘 기준으로 읽기 쉽게", () => {
    const of = (d: string) => relativeDay(d, "2026-12-16");
    expect(["2026-12-16", "2026-12-17", "2026-12-15", "2026-12-25", "2026-12-13", "2027-01-01"].map(of)).toEqual(["오늘", "내일", "어제", "D-9", "3일 전", "D-16"]);
  });
});

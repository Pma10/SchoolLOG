import { describe, expect, it } from "vitest";
import { groupRuns } from "./schedule";

const e = (date: string, name: string, holiday = false) => ({ date, name, holiday });

describe("groupRuns", () => {
  it("이어지는 같은 일정(방학 등)은 한 줄로 묶는다", () => {
    expect(
      groupRuns([e("2027-01-01", "겨울방학", true), e("2027-01-01", "신정", true), e("2027-01-02", "겨울방학", true), e("2027-01-03", "겨울방학", true)]),
    ).toEqual([
      { from: "2027-01-01", to: "2027-01-03", name: "겨울방학", holiday: true },
      { from: "2027-01-01", to: "2027-01-01", name: "신정", holiday: true },
    ]);
  });

  it("하루라도 끊기면 따로 보여준다", () => {
    expect(groupRuns([e("2026-12-14", "시험"), e("2026-12-16", "시험")]).map((r) => r.from)).toEqual(["2026-12-14", "2026-12-16"]);
  });
});

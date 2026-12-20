import { describe, expect, it } from "vitest";
import { morphFrom } from "./morph";

describe("morphFrom", () => {
  it("날짜 칸을 시트 자리에서 그 크기로 보이게 하는 역변환", () => {
    const target = { left: 20, top: 200, width: 400, height: 600 };
    const origin = { left: 120, top: 300, width: 40, height: 60 };
    expect(morphFrom(target, origin)).toEqual({ dx: 100, dy: 100, sx: 0.1, sy: 0.1 });
  });

  it("시트 크기가 0이어도 NaN을 만들지 않는다", () => {
    const m = morphFrom({ left: 0, top: 0, width: 0, height: 0 }, { left: 5, top: 5, width: 10, height: 10 });
    expect([m.sx, m.sy].every(Number.isFinite)).toBe(true);
  });
});

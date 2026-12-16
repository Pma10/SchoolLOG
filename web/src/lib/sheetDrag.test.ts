import { describe, expect, it } from "vitest";
import { shouldDismiss } from "./sheetDrag";

describe("shouldDismiss", () => {
  it("충분히 멀리 끌면 닫힌다", () => {
    expect(shouldDismiss(140, 600)).toBe(true);
  });

  it("조금만 끌고 천천히 놓으면 닫히지 않는다", () => {
    expect(shouldDismiss(60, 600)).toBe(false);
  });

  it("짧아도 빠르게 휙 내리면 닫힌다", () => {
    expect(shouldDismiss(50, 60)).toBe(true);
  });

  it("위로 끌거나 거의 안 움직이면 닫히지 않는다", () => {
    expect(shouldDismiss(-80, 50)).toBe(false);
    expect(shouldDismiss(10, 10)).toBe(false);
  });
});

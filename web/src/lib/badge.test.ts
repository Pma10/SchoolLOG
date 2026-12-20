import { describe, expect, it, vi } from "vitest";
import { setBadge } from "./badge";

describe("앱 아이콘 배지", () => {
  it("0보다 크면 숫자를 띄우고 0이면 지운다", () => {
    const set = vi.fn(async () => {});
    const clear = vi.fn(async () => {});
    setBadge(2, { setAppBadge: set, clearAppBadge: clear });
    expect(set).toHaveBeenCalledWith(2);
    setBadge(0, { setAppBadge: set, clearAppBadge: clear });
    expect(clear).toHaveBeenCalled();
  });

  it("지원하지 않는 브라우저에서도 던지지 않는다", () => {
    expect(() => setBadge(1, {})).not.toThrow();
  });
});

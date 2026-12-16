import { describe, expect, it } from "vitest";
import { installGuide, isIosBrowser, recentlyAsked } from "./install";

const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";

describe("isIosBrowser", () => {
  it("아이폰 Safari·Chrome, 데스크톱처럼 보이는 아이패드는 안내 대상", () => {
    expect(isIosBrowser(`${iphone} Version/18.0 Mobile/15E148 Safari/604.1`, 5)).toBe(true);
    expect(isIosBrowser(`${iphone} CriOS/130.0 Mobile/15E148 Safari/604.1`, 5)).toBe(true);
    expect(isIosBrowser("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15", 5)).toBe(true);
  });

  it("앱 속 브라우저, 맥, 안드로이드는 아니다", () => {
    expect(isIosBrowser(`${iphone} Mobile/15E148 KAKAOTALK 10.9.0`, 5)).toBe(false);
    expect(isIosBrowser(`${iphone} Mobile/15E148 Safari/604.1 NAVER(inapp; search; 2000)`, 5)).toBe(false);
    expect(isIosBrowser("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15", 0)).toBe(false);
    expect(isIosBrowser("Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36", 5)).toBe(false);
  });
});

describe("recentlyAsked", () => {
  it("7일 안에 물었으면 다시 묻지 않는다", () => {
    const now = Date.parse("2026-12-16T00:00:00Z");
    expect(recentlyAsked(null, now)).toBe(false);
    expect(recentlyAsked(String(now - 6 * 86400e3), now)).toBe(true);
    expect(recentlyAsked(String(now - 8 * 86400e3), now)).toBe(false);
  });
});

describe("installGuide", () => {
  it("기기에 맞는 설치 방법을 알려준다", () => {
    expect(installGuide(`${iphone} Version/18.0 Mobile/15E148 Safari/604.1`, 5)).toContain("공유 버튼");
    expect(installGuide(`${iphone} Mobile/15E148 KAKAOTALK 10.9.0`, 5)).toContain("Safari에서");
    expect(installGuide("Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36", 5)).toContain("브라우저 메뉴");
    expect(installGuide("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36", 0)).toContain("주소창");
  });
});

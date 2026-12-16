import { describe, expect, it } from "vitest";
import { spring, SPRINGS } from "./spring";
import { rubber } from "./swipe";

const points = (s: string) => s.slice("linear(".length, -1).split(",").map(Number);

describe("spring", () => {
  it("0에서 시작해 1에서 끝나고, 목표를 살짝 지나쳤다 돌아온다", () => {
    const p = points(spring(0.4, 0.3).easing);
    expect([p[0], p.at(-1)]).toEqual([0, 1]);
    expect(Math.max(...p)).toBeGreaterThan(1.02);
  });
  it("bounce가 클수록 더 많이 튕기고 더 오래 걸린다", () => {
    const soft = spring(0.4, 0.15), bouncy = spring(0.4, 0.4);
    expect(Math.max(...points(bouncy.easing))).toBeGreaterThan(Math.max(...points(soft.easing)));
    expect(bouncy.duration).toBeGreaterThan(soft.duration);
  });
});

describe("rubber", () => {
  it("끌수록 저항이 커지고 방향은 유지한다", () => {
    expect(rubber(0)).toBe(0);
    expect(rubber(-100)).toBe(-rubber(100));
    expect(rubber(100)).toBeLessThan(50);
    expect(rubber(400)).toBeLessThan(rubber(100) * 4);
  });
});

describe("시트 스프링", () => {
  const [response, bounce] = SPRINGS.sheet ?? [1, 0.1];
  const sheet = spring(response, bounce);
  const over = Math.max(...points(sheet.easing)) - 1;
  it("다른 화면 전환보다 빨리 자리 잡으면서 더 크게 튕긴다", () => {
    const soft = spring(...SPRINGS.soft);
    expect(sheet.duration).toBeLessThan(soft.duration - 100);
    expect(over).toBeGreaterThan(Math.max(...points(soft.easing)) - 1);
  });
  it("가장 높은 시트(700px)가 지나쳐도 아래 여유 64px 안이다", () => {
    expect(over * 700).toBeLessThan(64);
  });
});

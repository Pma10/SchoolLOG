/** 가로로 충분히 밀었을 때만 1(다음) 또는 -1(이전). 세로 스크롤은 0. */
export function swipeStep(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}

/** 끌 수 없는 방향으로 당길 때의 고무줄 저항. 멀리 끌수록 덜 따라온다. */
export const rubber = (x: number) => Math.sign(x) * Math.sqrt(Math.abs(x)) * 3;

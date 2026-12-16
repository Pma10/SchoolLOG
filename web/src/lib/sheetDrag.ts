/** 시트를 아래로 dy(px) 끌었다 놓았을 때, dt(ms) 동안의 움직임이면 닫을지. 멀리 끌었거나, 짧아도 빠르게 내렸으면 닫는다. */
export const shouldDismiss = (dy: number, dt: number): boolean =>
  dy > 120 || (dy > 40 && dy / Math.max(dt, 1) > 0.5);

export type Origin = { left: number; top: number; width: number; height: number };

/** origin(누른 날짜 칸)에서 target(시트)으로 커지는 첫 프레임. transform-origin: 0 0 기준. */
export function morphFrom(target: Origin, origin: Origin) {
  return {
    dx: origin.left - target.left,
    dy: origin.top - target.top,
    sx: target.width ? origin.width / target.width : 1,
    sy: target.height ? origin.height / target.height : 1,
  };
}

/**
 * SwiftUI의 spring(response, bounce)와 같은 감쇠 진동을 CSS linear() 곡선으로 만든다.
 * bounce는 0보다 크고 1보다 작다. 클수록 많이 튕긴다.
 */
export function spring(response: number, bounce: number, steps = 48) {
  const z = 1 - bounce;
  const w = (2 * Math.PI) / response;
  const wd = w * Math.sqrt(1 - z * z);
  const settle = Math.log(500) / (z * w); // 진폭이 0.2% 아래로 잦아드는 시간(초)
  const at = (t: number) => 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
  const points = Array.from({ length: steps + 1 }, (_, i) => (i === steps ? 1 : +at((settle * i) / steps).toFixed(4)));
  return { easing: `linear(${points.join(", ")})`, duration: Math.round(settle * 1000) };
}

// [response(초), bounce]. sheet가 지나치는 폭은 styles.css의 아래 여유(64px)를 넘으면 틈이 보인다.
export const SPRINGS = { sheet: [0.3, 0.32], morph: [0.38, 0.22], soft: [0.42, 0.28], snappy: [0.34, 0.34], bouncy: [0.4, 0.45] } as const;

/** linear()를 모르는 브라우저는 tokens.css의 cubic-bezier 값을 그대로 쓴다. */
export function installSprings() {
  if (!CSS.supports("animation-timing-function", "linear(0, 1)")) return;
  const root = document.documentElement.style;
  for (const [name, [response, bounce]] of Object.entries(SPRINGS)) {
    const s = spring(response, bounce);
    root.setProperty(`--spring-${name}`, s.easing);
    root.setProperty(`--spring-${name}-time`, `${s.duration}ms`);
  }
}

import { useRef } from "react";

/** key가 커지면 오른쪽에서, 작아지면 왼쪽에서 들어오는 CSS 클래스. 날짜·달·탭 번호에 쓴다. */
export function useSlide(key: string) {
  const last = useRef({ key, cls: "fade-in" });
  if (last.current.key !== key) last.current = { key, cls: key > last.current.key ? "slide-next" : "slide-prev" };
  return last.current.cls;
}

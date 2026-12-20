import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { morphFrom, type Origin } from "../lib/morph";
import { shouldDismiss } from "../lib/sheetDrag";
import { rubber } from "../lib/swipe";

const CLOSE_MS = 220; // styles.css의 .sheet transition과 맞춘다
const MORPH_CLOSE_MS = 280;

/** 바텀시트. 손잡이를 아래로 끌어 닫을 수 있고, 닫힐 때도 애니메이션이 나온다. */
export default function Sheet({ title, heading, origin, onClose, children }: { title: string; heading?: ReactNode; origin?: Origin; onClose: () => void; children: ReactNode }) {
  const [closing, setClosing] = useState(false);
  const el = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number } | null>(null);

  // 누른 날짜 칸에서 시트가 자라나듯, 첫 프레임을 그 칸 자리로 옮겨 둔다
  useLayoutEffect(() => {
    const node = el.current;
    if (!origin || !node) return;
    const m = morphFrom(node.getBoundingClientRect(), origin);
    node.style.setProperty("--morph-x", `${m.dx}px`);
    node.style.setProperty("--morph-y", `${m.dy}px`);
    node.style.setProperty("--morph-sx", String(m.sx));
    node.style.setProperty("--morph-sy", String(m.sy));
  }, [origin]);

  const close = () => {
    if (closing) return;
    setClosing(true);
    if (el.current) el.current.style.transform = "";
    setTimeout(onClose, origin ? MORPH_CLOSE_MS : CLOSE_MS);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  const move = (e: React.PointerEvent) => {
    if (!drag.current || !el.current) return;
    const raw = e.clientY - drag.current.y;
    const dy = raw < 0 ? rubber(raw) : raw; // 위로는 고무줄처럼 조금만 늘어난다
    el.current.style.transition = "none";
    el.current.style.transform = `translateY(${dy}px)`;
  };
  const up = (e: React.PointerEvent) => {
    if (!drag.current || !el.current) return;
    const { y, t } = drag.current;
    drag.current = null;
    el.current.style.transition = "";
    if (shouldDismiss(e.clientY - y, e.timeStamp - t)) close();
    else el.current.style.transform = "";
  };

  return (
    <div className={"backdrop" + (closing ? " closing" : "")} onClick={close}>
      <div ref={el} className={"sheet" + (origin ? " morph" : "") + (closing ? " closing" : "")} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div
          className="grabber"
          onPointerDown={(e) => {
            drag.current = { y: e.clientY, t: e.timeStamp };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          aria-hidden="true"
        />
        <div className="sheet-head">
          <h2>{heading ?? title}</h2>
          <button className="icon-btn" aria-label="닫기" onClick={close}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

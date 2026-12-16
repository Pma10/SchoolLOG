import { useEffect, useSyncExternalStore } from "react";
import { answer, flushToast, getToast, subscribe } from "../lib/toast";

export default function Toaster() {
  const t = useSyncExternalStore(subscribe, getToast);

  useEffect(flushToast, []);

  useEffect(() => {
    if (!t) return;
    if (!t.confirm) {
      const id = setTimeout(() => answer(false), 3000);
      return () => clearTimeout(id);
    }
    // Esc는 확인창만 닫고 뒤의 시트까지 닫지 않는다
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      answer(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [t]);

  if (!t) return null;
  if (!t.confirm) {
    return (
      <div className="toast-wrap">
        <div className="toast" role="status">{t.message}</div>
      </div>
    );
  }
  return (
    <div className="toast-wrap asking" onClick={(e) => e.target === e.currentTarget && answer(false)}>
      <div className="toast" role="alertdialog" aria-label={t.message}>
        <p>{t.message}</p>
        <div className="toast-actions">
          <button className="btn" onClick={() => answer(false)} autoFocus>취소</button>
          <button className={"btn primary" + (t.danger ? " destructive" : "")} onClick={() => answer(true)}>{t.confirm}</button>
        </div>
      </div>
    </div>
  );
}

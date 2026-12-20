import { useRef, useState } from "react";
import { Dishes } from "../components/MealView";
import { addDays, koDate, parseYmd, schoolDay, toYmd, WEEKDAYS } from "../lib/dates";
import { rubber, swipeStep } from "../lib/swipe";
import { useFetch } from "../lib/useFetch";
import { useSlide } from "../lib/useSlide";
import { useMe } from "../me";
import { MEAL_NAMES, type Meal } from "../types";

const TYPES = [1, 2, 3] as const;

export default function Meals() {
  const { me } = useMe();
  const today = toYmd(new Date());
  const [date, setDate] = useState(today);
  const [type, setType] = useState<(typeof TYPES)[number]>(2);
  const d = parseYmd(date);
  const monday = addDays(d, -((d.getDay() + 6) % 7));
  // 한 주씩 받아 두면 같은 주 안에서는 넘길 때 바로 보인다
  const { data, error, loading } = useFetch<Meal[]>(
    `/api/meals?from=${toYmd(monday)}&to=${toYmd(addDays(monday, 6))}`,
  );
  const meal = data?.find((m) => m.date === date && m.mealType === type);
  const week = Array.from({ length: 5 }, (_, i) => toYmd(addDays(monday, i)));
  const slide = useSlide(date + type);
  const typeSlide = useSlide(String(type));
  const step = (n: 1 | -1) => setDate((cur) => schoolDay(cur, n));

  // 카드가 손가락을 따라오다가, 충분히 밀면 넘어가고 아니면 튕겨 돌아온다
  const drag = useRef<{ x: number; y: number; on: boolean } | null>(null);
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.on) {
      const dy = e.clientY - d.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) return void (drag.current = null); // 세로 스크롤
      d.on = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    e.currentTarget.style.transition = "none";
    e.currentTarget.style.transform = `translateX(${Math.sign(dx) * Math.min(Math.abs(dx), 60) + rubber(Math.sign(dx) * Math.max(0, Math.abs(dx) - 60))}px) rotate(${dx / 120}deg)`;
  };
  const release = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const n = cancelled ? 0 : swipeStep(e.clientX - d.x, e.clientY - d.y);
    const el = e.currentTarget;
    el.style.transition = n ? "none" : ""; // 넘어가면 새 카드가 들어오고, 아니면 스프링으로 복귀
    el.style.transform = "";
    if (n) step(n);
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>급식</h1>
        {date !== today && <button className="btn ghost" onClick={() => setDate(today)}>오늘</button>}
      </div>

      <div className="segment" data-dir={typeSlide} role="radiogroup" aria-label="끼니" style={{ "--i": type - 1 } as React.CSSProperties}>
        <span className="segment-pill" aria-hidden="true" />
        {TYPES.map((t) => (
          <button key={t} role="radio" aria-checked={type === t} onClick={() => setType(t)}>{MEAL_NAMES[t]}</button>
        ))}
      </div>

      <div className="day-nav">
        <button className="icon-btn" aria-label="이전 날" onClick={() => step(-1)}>‹</button>
        <h2 aria-live="polite">{koDate(d)}{date === today && <span className="badge">오늘</span>}</h2>
        <button className="icon-btn" aria-label="다음 날" onClick={() => step(1)}>›</button>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      <div
        className="meal-swipe"
        onPointerDown={(e) => (drag.current = { x: e.clientX, y: e.clientY, on: false })}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={(e) => release(e, true)}
      >
        <section key={date + type} className={"card meal-card " + slide}>
          {meal ? (
            <>
              <Dishes dishes={meal.dishes} hide={me.allergyHide} />
              {meal.kcal && <p className="dish-note">{meal.kcal}</p>}
            </>
          ) : (
            <p className="empty">{loading && !data ? "불러오는 중…" : `${MEAL_NAMES[type]} 정보가 없어요`}</p>
          )}
        </section>
      </div>

      <section className="card">
        <h2>이번 주 {MEAL_NAMES[type]}</h2>
        <div className="week-meals">
          {week.map((wd) => {
            const x = parseYmd(wd);
            const m = data?.find((item) => item.date === wd && item.mealType === type);
            return (
              <button key={wd} className={"week-meal" + (wd === date ? " sel" : "")} onClick={() => setDate(wd)}>
                <span className="day">{x.getMonth() + 1}/{x.getDate()} {WEEKDAYS[x.getDay()]}</span>
                <span className="muted small">{m ? m.dishes.map((dd) => dd.name).join(", ") : "정보 없음"}</span>
              </button>
            );
          })}
        </div>
      </section>

      {me.allergies.length === 0 && <p className="notice">설정에서 알레르기를 체크하면 해당 메뉴를 표시하거나 숨겨드려요.</p>}
    </div>
  );
}

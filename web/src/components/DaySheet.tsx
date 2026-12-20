import { useState } from "react";
import { koDate, parseYmd, relativeDay, toYmd, WEEKDAYS } from "../lib/dates";
import { gcalUrl } from "../lib/gcal";
import type { Origin } from "../lib/morph";
import { teacherKey } from "../lib/teacher";
import { useMe } from "../me";
import { MEAL_NAMES, type Event, type Lesson, type Meal, type SchoolEvent } from "../types";
import EventForm from "./EventForm";
import Sheet from "./Sheet";

type Props = {
  date: string;
  origin?: Origin;
  events: Event[];
  school: SchoolEvent[];
  lessons: Lesson[] | null;
  meals: Meal[] | null;
  hide: boolean;
  onClose: () => void;
  onChanged: () => void;
};

export default function DaySheet({ date, origin, events, school, lessons, meals, hide, onClose, onChanged }: Props) {
  const { me } = useMe();
  const [form, setForm] = useState<{ event?: Event } | null>(null);
  const d = parseYmd(date);
  const weekend = d.getDay() === 0 || d.getDay() === 6;
  const sortedMeals = [...(meals ?? [])].sort((a, b) => (a.mealType === 2 ? -1 : b.mealType === 2 ? 1 : a.mealType - b.mealType));

  const hero = (
    <div className={"day-hero" + (school.some((e) => e.holiday) || d.getDay() === 0 ? " holiday" : "")}>
      <span className="day-num">{d.getDate()}</span>
      <span className="day-sub">
        <span>{d.getMonth() + 1}월 {WEEKDAYS[d.getDay()]}요일</span>
        <span className="badge">{relativeDay(date, toYmd(new Date()))}</span>
      </span>
    </div>
  );

  return (
    <Sheet title={form ? (form.event ? "일정 수정" : "일정 추가") : koDate(d)} heading={form ? undefined : hero} origin={origin} onClose={onClose}>
      {form ? (
        <EventForm date={date} event={form.event} onCancel={() => setForm(null)} onSaved={() => (setForm(null), onChanged())} />
      ) : (
        <>
          {school.map((e) => (
            <p key={e.name} className={"school-banner" + (e.holiday ? " holiday" : "")}>
              <span aria-hidden="true">{e.holiday ? "🎉" : "🏫"}</span>
              <strong>{e.name}</strong>
              <span className="small">{e.holiday ? "쉬는 날" : "학사일정"}</span>
            </p>
          ))}

          {events.map((e) => (
            <div key={e.id} className="ev-item">
              {e.pending ? (
                <div className={"ev-card " + e.kind}>
                  <span className="ev-kind">{e.kind} · 저장 대기</span>
                  <strong className="ev-title">{e.title}</strong>
                  {e.subject && <span className="muted small">{e.subject}</span>}
                  {e.memo && <span className="ev-memo">{e.memo}</span>}
                </div>
              ) : (
                <>
                  <button className={"ev-card " + e.kind} onClick={() => setForm({ event: e })}>
                    <span className="ev-kind">{e.kind}</span>
                    <strong className="ev-title">{e.title}</strong>
                    <span className="muted small">
                      {[e.subject, e.remindDaysBefore === null ? "" : `🔔 ${e.remindDaysBefore === 0 ? "당일" : e.remindDaysBefore + "일 전"}`].filter(Boolean).join(" · ")}
                    </span>
                    {e.memo && <span className="ev-memo">{e.memo}</span>}
                  </button>
                  <a className="small tap" href={gcalUrl(e)} target="_blank" rel="noopener noreferrer">+ 구글 캘린더에 추가</a>
                </>
              )}
            </div>
          ))}
          {events.length === 0 && <p className="empty">아직 적어둔 일정이 없어요</p>}
          <button className="btn primary block" onClick={() => setForm({})}>+ 일정 추가</button>

          {lessons?.length ? (
            <section className="card">
              <h2>시간표</h2>
              <ol className="periods">
                {lessons.map((l) => (
                  <li key={l.period}><span className="no" aria-label={`${l.period}교시`}>{l.period}</span><span>{l.subject}{me.teachers?.[teacherKey(l.subject)] && <small className="teacher muted">{me.teachers[teacherKey(l.subject)]}</small>}</span></li>
                ))}
              </ol>
            </section>
          ) : (
            !weekend && <p className="empty">{lessons ? "시간표가 없어요" : "시간표를 불러오지 못했어요"}</p>
          )}

          {sortedMeals.length ? (
            <section className="card">
              <h2>급식</h2>
              {sortedMeals.map((m) => {
                const shown = hide ? m.dishes.filter((x) => !x.conflict) : m.dishes;
                return (
                  <div key={m.mealType} className="food-row">
                    <span className="muted small">{MEAL_NAMES[m.mealType]}{m.kcal && ` · ${m.kcal}`}</span>
                    <ul className="foods">
                      {shown.map((x, i) => (
                        <li key={i} className={x.conflict ? "conflict" : ""}>{x.conflict && "⚠ "}{x.name}</li>
                      ))}
                    </ul>
                    {shown.length < m.dishes.length && <span className="dish-note">알레르기 메뉴 {m.dishes.length - shown.length}개를 숨겼어요</span>}
                  </div>
                );
              })}
            </section>
          ) : (
            !weekend && <p className="empty">{meals ? "급식 정보가 없어요" : "급식을 불러오지 못했어요"}</p>
          )}
        </>
      )}
    </Sheet>
  );
}

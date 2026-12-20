import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import MealView from "../components/MealView";
import { currentLesson, DEFAULT_START } from "../lib/bell";
import { addDays, dayLabel, homeDate, koDate, parseYmd, toYmd } from "../lib/dates";
import { toast } from "../lib/toast";
import { useFetch } from "../lib/useFetch";
import { teacherKey } from "../lib/teacher";
import { useMe } from "../me";
import { buildBrief, greeting } from "../lib/brief";
import type { Event, Lesson, Meal, SchoolEvent, Weather } from "../types";

export default function Today() {
  const { me } = useMe();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const today = toYmd(now);
  // 18시가 지나면 오늘 일정이 끝난 것으로 보고 다음 등교일을 보여준다
  const viewDate = homeDate(now);
  const viewDay = parseYmd(viewDate);
  const label = dayLabel(viewDate, now);
  const weekend = viewDay.getDay() === 0 || viewDay.getDay() === 6;
  const meals = useFetch<Meal[]>(`/api/meals?from=${viewDate}&to=${viewDate}`);
  const lessons = useFetch<Lesson[]>(`/api/timetable?from=${viewDate}&to=${viewDate}`);
  const events = useFetch<Event[]>(`/api/events?from=${today}&to=${toYmd(addDays(now, 7))}`);
  // 날짜를 붙여 어제 저장한 예보가 오늘 것처럼 보이지 않게 한다. 실패해도 브리프에서 날씨 줄만 빠진다.
  const weather = useFetch<Weather>(`/api/weather?d=${today}`);
  const school = useFetch<SchoolEvent[]>(`/api/schedule?from=${viewDate}&to=${viewDate}`);
  const schoolDay = (school.data ?? []).filter((e) => e.date === viewDate);
  const holiday = schoolDay.some((e) => e.holiday);

  const brief = buildBrief({
    now,
    viewDate,
    weather: weather.data ?? undefined,
    events: events.data ?? undefined,
    meals: meals.data ?? undefined,
    lessons: lessons.data ?? undefined,
    allergyHide: me.allergyHide,
    holiday,
  });
  const pending = weather.loading || events.loading || meals.loading || lessons.loading;
  const current = currentLesson(lessons.data ?? [], now, me.periodStart ?? DEFAULT_START);

  async function share() {
    if (!me.school) return;
    const url = `${location.origin}/s/${me.school.office}/${me.school.code}/${me.grade}/${encodeURIComponent(me.classNm ?? "")}`;
    const title = `${me.school.name} 오늘 급식·시간표`;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast("링크를 복사했어요");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast("공유할 수 없어요");
    }
  }

  return (
    <div className="page">
      <div className="row">
        <div>
          <h1 className="hero">{koDate(viewDay)}</h1>
          <p className="muted">{me.school?.name} {me.grade}학년 {me.classNm}반</p>
        </div>
        <button className="btn ghost" onClick={share}>오늘 공유</button>
      </div>

      {schoolDay.map((e) => (
        <p key={e.name} className={"school-banner" + (e.holiday ? " holiday" : "")}>
          <span aria-hidden="true">{e.holiday ? "🎉" : "🏫"}</span>
          <strong>{e.name}</strong>
          <span className="small">{e.holiday ? "쉬는 날" : "학사일정"}</span>
        </p>
      ))}

      <section className="card brief" aria-label={`${label}의 브리프`}>
        <div className="brief-head">
          <h2>{greeting(now)}</h2>
          <span className="muted small">{label}의 브리프{weather.data && ` · ${weather.data.place} 날씨`}</span>
        </div>
        <ul className="brief-list">
          {brief.map((it, i) => (
            <li key={i} className={"brief-item" + (it.tone === "warn" ? " warn" : "")}>
              <span className="brief-icon" aria-hidden="true">{it.icon}</span>
              <span>{it.text}</span>
            </li>
          ))}
          {pending && <li className="brief-item" aria-hidden="true"><span className="skeleton" /></li>}
        </ul>
      </section>

      {!holiday && (
        <>
          <section className="card">
            <div className="row"><h2>{label} 시간표</h2>{current && <span className="badge">지금 {current.period}교시</span>}</div>
            {lessons.error ? <p className="error">{lessons.error}</p>
              : lessons.data?.length ? (
                <ol className="stack" style={{ margin: 0, padding: 0, listStyle: "none" }}>
                  {lessons.data.map((l) => (
                    <li key={l.period} className={"lesson" + (current?.period === l.period ? " now" : "")}>
                      <span className="no" aria-label={`${l.period}교시`}>{l.period}</span>
                      <strong>{l.subject}</strong>
                      {me.teachers?.[teacherKey(l.subject)] && <span className="muted small">{me.teachers[teacherKey(l.subject)]}</span>}
                      {current?.period === l.period && <span className="badge lesson-left">{current.left}분 남음</span>}
                    </li>
                  ))}
                </ol>
              ) : <p className="empty">{lessons.loading ? "불러오는 중…" : weekend ? "주말이에요 🎉" : `${label} 시간표가 없어요`}</p>}
          </section>

          <section className="card">
            <h2>{label} 급식</h2>
            {meals.error ? <p className="error">{meals.error}</p>
              : meals.loading && !meals.data ? <p className="empty">불러오는 중…</p>
              : <MealView meals={meals.data ?? []} hide={me.allergyHide} />}
          </section>
        </>
      )}

      <section className="card">
        <div className="row"><h2>다가오는 일정</h2><Link to="/calendar" className="small tap">캘린더</Link></div>
        {events.error ? <p className="error">{events.error}</p>
          : events.data?.length ? (
            events.data.map((e) => {
              const d = Math.round((parseYmd(e.date).getTime() - parseYmd(today).getTime()) / 864e5);
              return (
                <div key={e.id} className="event-row">
                  <span className={"dot " + e.kind} />
                  <div className="grow">
                    <div className="t">{e.subject} {e.title}</div>
                    <div className="muted small">{e.kind}</div>
                  </div>
                  <span className="badge">{d === 0 ? "D-DAY" : `D-${d}`}</span>
                </div>
              );
            })
          ) : <p className="empty">{events.loading ? "불러오는 중…" : "7일 안에 일정이 없어요"}</p>}
      </section>
    </div>
  );
}

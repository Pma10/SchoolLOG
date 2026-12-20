import { Link, useParams } from "react-router-dom";
import MealView from "../components/MealView";
import { koDate, parseYmd } from "../lib/dates";
import { useFetch } from "../lib/useFetch";
import type { PublicToday as Day } from "../types";

/** 로그인 없이 여는 학교·반의 오늘 페이지. 개인 일정은 없고 급식·시간표·학사일정만 보여준다. */
export default function PublicToday() {
  const { office, code, grade, classNm } = useParams();
  const path = office && code && grade && classNm
    ? `/api/public/today?office=${encodeURIComponent(office)}&code=${encodeURIComponent(code)}&grade=${encodeURIComponent(grade)}&classNm=${encodeURIComponent(classNm)}`
    : null;
  const { data, error, loading } = useFetch<Day>(path);

  return (
    <div className="page">
      {loading && !data && <p className="muted">불러오는 중…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {data && (
        <>
          <div>
            <h1 className="hero">{data.school.name}</h1>
            <p className="muted">{grade}학년 {classNm}반 · {koDate(parseYmd(data.date))}</p>
          </div>
          <section className="card">
            <h2>오늘 급식</h2>
            <MealView meals={data.meals} hide={false} />
          </section>
          <section className="card">
            <h2>오늘 시간표</h2>
            {data.lessons.length ? (
              <ol className="stack" style={{ margin: 0, padding: 0, listStyle: "none" }}>
                {data.lessons.map((l) => (
                  <li key={l.period} className="lesson">
                    <span className="no" aria-label={`${l.period}교시`}>{l.period}</span>
                    <strong>{l.subject}</strong>
                  </li>
                ))}
              </ol>
            ) : <p className="empty">오늘 시간표가 없어요</p>}
          </section>
          {data.schedule.length > 0 && (
            <section className="card">
              <h2>학사일정</h2>
              {data.schedule.map((e) => (
                <p key={e.name} className={"school-banner" + (e.holiday ? " holiday" : "")}>
                  <span aria-hidden="true">{e.holiday ? "🎉" : "🏫"}</span>
                  <strong>{e.name}</strong>
                  <span className="small">{e.holiday ? "쉬는 날" : "학사일정"}</span>
                </p>
              ))}
            </section>
          )}
        </>
      )}
      <Link to="/" className="btn primary block">내 급식·시간표도 보기</Link>
    </div>
  );
}

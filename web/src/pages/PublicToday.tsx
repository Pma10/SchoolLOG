import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import MealView from "../components/MealView";
import { addDays, koDate, parseYmd, toYmd } from "../lib/dates";
import { useFetch } from "../lib/useFetch";
import type { PublicToday as Day } from "../types";

/** 로그인 없이 여는 학교·반의 급식·시간표 페이지. 개인 일정은 없고 학교 공개 정보만 보여준다. */
export default function PublicToday() {
  const { office, code, grade, classNm } = useParams();
  const [params, setParams] = useSearchParams();
  const [qr, setQr] = useState("");
  const today = toYmd(new Date());
  const date = params.get("date") || today;
  const query = office && code && grade && classNm
    ? `office=${encodeURIComponent(office)}&code=${encodeURIComponent(code)}&grade=${encodeURIComponent(grade)}&classNm=${encodeURIComponent(classNm)}&date=${date}`
    : "";
  const { data, error, loading } = useFetch<Day>(query ? `/api/public/today?${query}` : null);

  const shift = (n: number) => {
    setQr("");
    setParams({ date: toYmd(addDays(parseYmd(date), n)) });
  };
  async function toggleQr() {
    if (qr) return setQr("");
    try {
      const { default: QRCode } = await import("qrcode");
      setQr(await QRCode.toDataURL(location.href, { margin: 1, width: 220 }));
    } catch {
      /* QR을 못 만들면 버튼만 반응하지 않는다 */
    }
  }
  const label = date === today ? "오늘" : `${parseYmd(date).getMonth() + 1}월 ${parseYmd(date).getDate()}일`;

  return (
    <div className="page">
      <div className="row">
        <div>
          <h1 className="hero">{data?.school.name ?? "SchoolLOG"}</h1>
          <p className="muted">{grade}학년 {classNm}반</p>
        </div>
        <button className="btn ghost" onClick={toggleQr}>{qr ? "QR 닫기" : "QR"}</button>
      </div>
      {qr && (
        <section className="card" style={{ textAlign: "center" }}>
          <img src={qr} alt="이 페이지 QR 코드" width={220} height={220} />
          <p className="muted small">스캔하면 이 페이지가 열려요</p>
        </section>
      )}
      <div className="day-nav">
        <button className="icon-btn" aria-label="이전 날" onClick={() => shift(-1)}>‹</button>
        <h2 aria-live="polite">{koDate(parseYmd(date))}{date === today && <span className="badge">오늘</span>}</h2>
        <button className="icon-btn" aria-label="다음 날" onClick={() => shift(1)}>›</button>
      </div>
      {date !== today && <button className="btn ghost block" onClick={() => (setQr(""), setParams({}))}>오늘로</button>}
      {loading && !data && <p className="muted">불러오는 중…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {data && (
        <>
          <section className="card">
            <h2>{label} 급식</h2>
            <MealView meals={data.meals} hide={false} />
          </section>
          <section className="card">
            <h2>{label} 시간표</h2>
            {data.lessons.length ? (
              <ol className="stack" style={{ margin: 0, padding: 0, listStyle: "none" }}>
                {data.lessons.map((l) => (
                  <li key={l.period} className="lesson">
                    <span className="no" aria-label={`${l.period}교시`}>{l.period}</span>
                    <strong>{l.subject}</strong>
                  </li>
                ))}
              </ol>
            ) : <p className="empty">{label} 시간표가 없어요</p>}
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

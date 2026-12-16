import { useState } from "react";
import { api } from "../api";
import Sheet from "../components/Sheet";
import { addDays, eachDay, parseYmd, toYmd, weekRange, WEEKDAYS } from "../lib/dates";
import { teacherKey } from "../lib/teacher";
import { useFetch } from "../lib/useFetch";
import { useSlide } from "../lib/useSlide";
import { useMe } from "../me";
import type { Lesson, Me } from "../types";

export default function Timetable() {
  const { me } = useMe();
  const [anchor, setAnchor] = useState(() => new Date());
  const { from, to } = weekRange(anchor);
  const { data, error, loading, reload } = useFetch<Lesson[]>(`/api/timetable?from=${from}&to=${to}`);
  const [editing, setEditing] = useState<Lesson | null>(null);
  const today = toYmd(new Date());
  const days = eachDay(from, to);
  const slide = useSlide(from);
  const periods = Math.max(0, ...(data ?? []).map((l) => l.period));

  return (
    <div className="page">
      <div className="page-head">
        <h1>시간표</h1>
        <div>
          <button className="icon-btn" aria-label="이전 주" onClick={() => setAnchor(addDays(parseYmd(from), -7))}>‹</button>
          <button className="icon-btn" aria-label="다음 주" onClick={() => setAnchor(addDays(parseYmd(from), 7))}>›</button>
        </div>
      </div>
      <p className="muted small">{me.school?.name} · {me.grade}학년 {me.classNm}반</p>
      {error && <p className="error" role="alert">{error}</p>}
      {loading && !data && <p className="muted">불러오는 중…</p>}
      {data && periods === 0 && <p className="empty card">이 주의 시간표가 없어요</p>}
      {data && periods > 0 && (
        <>
          <div key={from} className={"tt " + slide}>
            <div />
            {days.map((d) => (
              <div key={d} className={"tt-head" + (d === today ? " today" : "")}>{WEEKDAYS[parseYmd(d).getDay()]}<span className="tt-date">{parseYmd(d).getMonth() + 1}/{parseYmd(d).getDate()}</span></div>
            ))}
            {Array.from({ length: periods }, (_, i) => i + 1).flatMap((p) => [
              <div key={"p" + p} className="tt-period">{p}</div>,
              ...days.map((d) => {
                const l = data.find((x) => x.date === d && x.period === p);
                return l ? (
                  <button key={d + p} className={"tt-cell" + (d === today ? " today" : "") + (l.overridden ? " over" : "")} onClick={() => setEditing(l)} aria-label={`${WEEKDAYS[parseYmd(d).getDay()]}요일 ${p}교시 ${l.subject} ${me.teachers?.[teacherKey(l.subject)] ?? ""}`.trim()}>
                    {l.subject}
                    {me.teachers?.[teacherKey(l.subject)] && <span className="tt-teacher">{me.teachers[teacherKey(l.subject)]}</span>}
                  </button>
                ) : (
                  <div key={d + p} className="tt-cell empty-cell" />
                );
              }),
            ])}
          </div>
          <p className="muted small">과목을 누르면 선생님 이름을 적거나, 내 시간표에 맞게 과목을 바꿀 수 있어요.</p>
        </>
      )}
      {editing && (
        <OverrideSheet
          lesson={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

function OverrideSheet({ lesson, onClose, onSaved }: { lesson: Lesson; onClose: () => void; onSaved: () => void }) {
  const { me, setMe } = useMe();
  const weekday = parseYmd(lesson.date).getDay();
  const [subject, setSubject] = useState(lesson.subject);
  const [typed, setTyped] = useState<string | null>(null); // null: 손대지 않음
  // shortcut: 과목 이름 하나에 선생님 한 명. 교시마다 다르면 요일·교시 기준으로 바꾼다
  const teacher = typed ?? me.teachers?.[teacherKey(subject)] ?? "";
  const [error, setError] = useState("");

  /** value가 null이면 원래 과목으로 되돌린다. */
  async function put(value: string | null) {
    try {
      if (value !== null && typed !== null) {
        setMe(await api<Me>("/api/me", { method: "PATCH", json: { teachers: { ...me.teachers, [teacherKey(value)]: typed.trim() } } }));
      }
      // 과목을 그대로 둔 저장은 시간표 수정으로 남기지 않는다
      if (value !== lesson.subject) await api("/api/timetable/overrides", { method: "PUT", json: { weekday, period: lesson.period, subject: value } });
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Sheet title={`${WEEKDAYS[weekday]}요일 ${lesson.period}교시`} onClose={onClose}>
      <form className="stack" style={{ gap: 12 }} onSubmit={(e) => (e.preventDefault(), put(subject.trim()))}>
        <label className="stack">
          <span className="muted small">선생님 (같은 과목의 모든 칸에 표시돼요)</span>
          <input className="input" value={teacher} maxLength={20} placeholder="선생님 이름" onChange={(e) => setTyped(e.target.value)} />
        </label>
        <label className="stack">
          <span className="muted small">과목 (바꾸면 매주 {WEEKDAYS[weekday]}요일 {lesson.period}교시에 표시돼요)</span>
          <input className="input" value={subject} maxLength={30} onChange={(e) => setSubject(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block" disabled={!subject.trim()}>저장</button>
        {lesson.overridden && <button type="button" className="btn block" onClick={() => put(null)}>원래대로</button>}
      </form>
    </Sheet>
  );
}

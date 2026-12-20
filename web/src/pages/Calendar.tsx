import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "../api";
import DaySheet from "../components/DaySheet";
import EventForm from "../components/EventForm";
import Sheet from "../components/Sheet";
import { cache, prefetch } from "../lib/cache";
import { eachDay, monthGridRange, parseYmd, toYmd, WEEKDAYS } from "../lib/dates";
import type { Origin } from "../lib/morph";
import { outbox } from "../lib/outbox";
import { parseQuick, type QuickDraft } from "../lib/quick";
import { useFetch } from "../lib/useFetch";
import { useSlide } from "../lib/useSlide";
import { useMe } from "../me";
import { groupRuns } from "../lib/schedule";
import type { Event, Lesson, Meal, SchoolEvent } from "../types";

export default function Calendar() {
  const { me } = useMe();
  const location = useLocation();
  const navigate = useNavigate();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selected, setSelected] = useState<string | null>(null);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [quick, setQuick] = useState("");
  const [draft, setDraft] = useState<QuickDraft | null>(() =>
    new URLSearchParams(location.search).get("add") === "1"
      ? { date: toYmd(new Date()), kind: "수행평가", subject: "", title: "" }
      : null,
  );
  const [pending, setPending] = useState(() => outbox.load(me.id));
  useEffect(() => {
    const sync = () => setPending(outbox.load(me.id));
    addEventListener("sl:outbox", sync);
    return () => removeEventListener("sl:outbox", sync);
  }, [me.id]);
  const { from, to } = monthGridRange(month);
  const q = `?from=${from}&to=${to}`;
  const events = useFetch<Event[]>(`/api/events${q}`);
  const meals = useFetch<Meal[]>(`/api/meals${q}`);
  const lessons = useFetch<Lesson[]>(`/api/timetable${q}`);
  const school = useFetch<SchoolEvent[]>(`/api/schedule${q}`);
  // 앞뒤 달의 점과 학사일정을 미리 받아 두어, 넘기자마자 채워진 채로 보이게 한다
  useEffect(() => {
    for (const n of [-1, 1]) {
      const r = monthGridRange(new Date(month.getFullYear(), month.getMonth() + n, 1));
      for (const p of ["/api/events", "/api/schedule"]) {
        const path = `${p}?from=${r.from}&to=${r.to}`;
        prefetch(cache, path, () => api(path));
      }
    }
  }, [month]);
  const today = toYmd(new Date());
  const slide = useSlide(from);
  const md = (s: string) => `${parseYmd(s).getMonth() + 1}/${parseYmd(s).getDate()}(${WEEKDAYS[parseYmd(s).getDay()]})`;
  const monthKey = toYmd(month).slice(0, 7);
  const runs = groupRuns((school.data ?? []).filter((e) => e.date.startsWith(monthKey)));
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const openDay = (date: string, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setOrigin({ left: r.left, top: r.top, width: r.width, height: r.height });
    setSelected(date);
  };
  const eventsChanged = () => {
    events.reload();
    window.dispatchEvent(new Event("sl:events"));
  };
  const addQuick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quick.trim()) return;
    setDraft(parseQuick(quick, new Date()));
    setQuick("");
  };
  const closeDraft = () => {
    setDraft(null);
    if (location.search) navigate("/calendar", { replace: true });
  };
  const pendingEvents: Event[] = pending
    .filter((e) => e.date >= from && e.date <= to)
    .map((e) => ({
      id: `local-${e.key}`, date: e.date, kind: e.kind, subject: e.subject, title: e.title,
      memo: e.memo, remindDaysBefore: e.remindDaysBefore, pending: true,
    }));
  const allEvents = [...(events.data ?? []), ...pendingEvents];

  return (
    <div className="page">
      <div className="page-head">
        <h1>{month.getFullYear()}년 {month.getMonth() + 1}월</h1>
        <div>
          <button className="btn ghost" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>오늘</button>
          <button className="icon-btn" aria-label="이전 달" onClick={() => shift(-1)}>‹</button>
          <button className="icon-btn" aria-label="다음 달" onClick={() => shift(1)}>›</button>
        </div>
      </div>

      <form className="searchbar" onSubmit={addQuick}>
        <input className="input" maxLength={100} placeholder="한 줄로 추가 (예: 내일 수학 수행평가)" aria-label="일정 빠르게 추가" value={quick} onChange={(e) => setQuick(e.target.value)} />
        <button className="btn primary" disabled={!quick.trim()}>추가</button>
      </form>

      <div className="card" style={{ padding: 8 }}>
        <div className="cal-weekdays">{WEEKDAYS.map((w) => <span key={w}>{w}</span>)}</div>
        <div key={from} className={"cal-grid " + slide}>
          {eachDay(from, to).map((date) => {
            const d = parseYmd(date);
            const kinds = [...new Set(allEvents.filter((e) => e.date === date).map((e) => e.kind))];
            const ofDay = (school.data ?? []).filter((e) => e.date === date);
            return (
              <button
                key={date}
                className={"cal-day" + (d.getMonth() !== month.getMonth() ? " other" : "") + (date === today ? " today" : "") + (date === selected ? " sel" : "") + (ofDay.some((e) => e.holiday) ? " holiday" : "")}
                onClick={(e) => openDay(date, e.currentTarget)}
                aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일${kinds.length ? `, 일정 ${kinds.length}종류` : ""}${ofDay.map((e) => `, ${e.name}`).join("")}`}
              >
                <span className="num">{d.getDate()}</span>
                <span className="cal-dots">{kinds.map((k) => <span key={k} className={"dot " + k} />)}</span>
                {ofDay[0] && <span className="cal-school" aria-hidden="true">{ofDay[0].name}</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="chips small muted" aria-label="범례">
        {(["수행평가", "시험", "과제", "기타"] as const).map((k) => (
          <span key={k}><span className={"dot " + k} /> {k}</span>
        ))}
      </div>
      {events.error && <p className="error" role="alert">{events.error}</p>}

      <section className="card">
        <h2>{month.getMonth() + 1}월 학사일정</h2>
        {school.error ? <p className="error" role="alert">{school.error}</p>
          : runs.length ? runs.map((r) => (
            <button key={r.from + r.name} className="event-row" onClick={(e) => openDay(r.from, e.currentTarget)}>
              <span className={"sched-date" + (r.holiday ? " holiday" : "")}>{md(r.from)}{r.to !== r.from && ` ~ ${md(r.to)}`}</span>
              <span className="grow t">{r.name}</span>
            </button>
          )) : <p className="empty">{school.loading ? "불러오는 중…" : "이 달에 등록된 학사일정이 없어요"}</p>}
      </section>

      {selected && (
        <DaySheet
          date={selected}
          origin={origin ?? undefined}
          events={allEvents.filter((e) => e.date === selected)}
          school={(school.data ?? []).filter((e) => e.date === selected)}
          lessons={lessons.data ? lessons.data.filter((l) => l.date === selected) : null}
          meals={meals.data ? meals.data.filter((m) => m.date === selected) : null}
          hide={me.allergyHide}
          onClose={() => (setSelected(null), setOrigin(null))}
          onChanged={eventsChanged}
        />
      )}

      {draft && (
        <Sheet title="일정 추가" onClose={closeDraft}>
          <EventForm
            date={draft.date}
            draft={draft}
            onCancel={closeDraft}
            onSaved={() => {
              const d = parseYmd(draft.date);
              setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
              closeDraft();
              eventsChanged();
            }}
          />
        </Sheet>
      )}
    </div>
  );
}

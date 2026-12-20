import { useEffect, useRef, useState } from "react";
import { NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ApiError, api } from "./api";
import { setBadge } from "./lib/badge";
import { cache } from "./lib/cache";
import { toYmd } from "./lib/dates";
import { offerInstall } from "./lib/install";
import { outbox } from "./lib/outbox";
import { toast } from "./lib/toast";
import { useFetch } from "./lib/useFetch";
import { useSlide } from "./lib/useSlide";
import { MeContext } from "./me";
import Calendar from "./pages/Calendar";
import Login from "./pages/Login";
import Meals from "./pages/Meals";
import Onboarding from "./pages/Onboarding";
import PublicToday from "./pages/PublicToday";
import Settings from "./pages/Settings";
import Timetable from "./pages/Timetable";
import Today from "./pages/Today";
import type { Event, Me } from "./types";

const ICONS: Record<string, string> = {
  "/": "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  "/calendar": "M4 5h16v15H4zM4 10h16M8 3v4M16 3v4",
  "/meals": "M6 3v8a2 2 0 0 0 2 2v8M10 3v8M18 3c-2 2-2 6 0 8v10",
  "/timetable": "M4 4h16v16H4zM4 10h16M4 15h16M10 4v16",
  "/settings": "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-2-4-2 1-2-1-1-2h-4l-1 2-2 1-2-1-2 4 2 1v2l-2 1 2 4 2-1 2 1 1 2h4l1-2 2-1 2 1 2-4-2-1z",
};
const TABS = [
  ["/", "오늘"],
  ["/calendar", "캘린더"],
  ["/meals", "급식"],
  ["/timetable", "시간표"],
  ["/settings", "설정"],
] as const;

export default function App() {
  const { pathname } = useLocation();
  const isPublic = pathname.startsWith("/s/");
  const [me, showMe] = useState<Me | null>(() => cache.getMe() ?? null);
  const [error, setError] = useState("");
  const [signedOut, setSignedOut] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const edited = useRef(false); // 사용자가 그 사이 설정을 바꿨으면 늦게 온 서버 응답으로 덮지 않는다
  const flushing = useRef(false);

  const tab = Math.max(0, TABS.findIndex(([to]) => to === pathname));
  const slide = useSlide(String(tab));
  const onboarded = !!(me?.school && me.grade && me.classNm);
  const today = toYmd(new Date());
  const todayEvents = useFetch<Event[]>(!isPublic && onboarded ? `/api/events?from=${today}&to=${today}` : null);

  const setMe = (m: Me) => {
    edited.current = true;
    setSignedOut(false);
    cache.setMe(m);
    showMe(m);
  };

  // 어느 요청이든 401이면 저장해 둔 화면을 지우고 로그인으로
  useEffect(() => {
    const out = () => {
      cache.clear();
      showMe(null);
      setSignedOut(true);
    };
    addEventListener("sl:unauthorized", out);
    return () => removeEventListener("sl:unauthorized", out);
  }, []);

  useEffect(() => {
    if (isPublic) return;
    (async () => {
      const fresh = await api<Me>("/api/me");
      if (edited.current) return;
      cache.setMe(fresh);
      showMe(fresh);
    })().catch((e) => {
      // 저장해 둔 정보가 있으면 오프라인으로 연다
      if (!(e instanceof ApiError && e.status === 401) && !cache.getMe()) setError(e.message);
    });
  }, [isPublic]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  // 홈 화면 앱 아이콘에 오늘 일정 수를 띄운다
  useEffect(() => {
    if (isPublic || !onboarded || !todayEvents.data) return;
    setBadge(todayEvents.data.length);
  }, [isPublic, onboarded, todayEvents.data]);

  useEffect(() => {
    if (isPublic || !onboarded) return;
    const reload = () => todayEvents.reload();
    addEventListener("sl:events", reload);
    addEventListener("focus", reload);
    return () => {
      removeEventListener("sl:events", reload);
      removeEventListener("focus", reload);
    };
  }, [isPublic, onboarded, todayEvents.reload]);

  // 오프라인에서 추가해 둔 일정을 연결되면 올린다
  const ownerId = me?.id;
  useEffect(() => {
    if (isPublic || !ownerId) return;
    const flush = async () => {
      if (flushing.current || !navigator.onLine || !outbox.load(ownerId).length) return;
      flushing.current = true;
      try {
        const { sent } = await outbox.flush(ownerId, (e) =>
          api("/api/events", {
            method: "POST",
            json: { date: e.date, kind: e.kind, subject: e.subject, title: e.title, memo: e.memo, remindDaysBefore: e.remindDaysBefore },
          }),
        );
        if (sent) {
          toast(`${sent}개의 일정을 저장했어요`);
          dispatchEvent(new Event("sl:events"));
        }
      } finally {
        flushing.current = false;
        dispatchEvent(new Event("sl:outbox"));
      }
    };
    flush();
    addEventListener("online", flush);
    addEventListener("focus", flush);
    return () => {
      removeEventListener("online", flush);
      removeEventListener("focus", flush);
    };
  }, [isPublic, ownerId]);

  useEffect(() => (!isPublic && onboarded ? offerInstall() : undefined), [isPublic, onboarded]);

  if (isPublic) {
    return (
      <Routes>
        <Route path="/s/:office/:code/:grade/:classNm" element={<PublicToday />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }
  if (signedOut) return <Login onDone={setMe} />;
  if (error) return <div className="page center"><p>{error}</p><button className="btn" onClick={() => location.reload()}>다시 시도</button></div>;
  if (!me) return <div className="page center muted">불러오는 중…</div>;
  if (!onboarded) return <Onboarding onDone={setMe} />;

  return (
    <MeContext.Provider value={{ me, setMe }}>
      <div className="app">
        {!online && <p className="offline" role="status">오프라인이에요. 저장해 둔 내용을 보여드려요.</p>}
        <div key={pathname} className={slide}>
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/meals" element={<Meals />} />
          <Route path="/timetable" element={<Timetable />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </div>
        <nav className="tabbar" aria-label="주 메뉴" data-dir={slide} style={{ "--i": tab } as React.CSSProperties}>
          <span className="tab-pill" aria-hidden="true" />
          {TABS.map(([to, label]) => (
            <NavLink key={to} to={to} end className={({ isActive }) => "tab" + (isActive ? " active" : "")}>
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={ICONS[to]} />
              </svg>
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </MeContext.Provider>
  );
}

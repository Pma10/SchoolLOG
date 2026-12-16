import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "../api";
import CalendarLink from "../components/CalendarLink";
import GoogleConnect from "../components/GoogleConnect";
import { cache } from "../lib/cache";
import { installed, installGuide, promptInstall } from "../lib/install";
import { ask, toast, toastAfterReload } from "../lib/toast";
import { makeQueue } from "../lib/queue";
import { getTheme, setTheme } from "../lib/theme";
import { disablePush, dropPush, enablePush, needsIosInstall, pushState, type PushState } from "../lib/push";
import { useMe } from "../me";
import { ALLERGENS, type Me } from "../types";

export default function Settings() {
  const { me, setMe } = useMe();
  const [push, setPush] = useState<PushState | "loading">("loading");
  const [theme, setThemeState] = useState(getTheme);
  const [guide, setGuide] = useState("");

  // 설정 변경은 순서대로 하나씩 보낸다. 빠르게 연타해도 앞선 선택이 덮어써지지 않게.
  const queue = useRef(makeQueue()).current;
  const allergies = useRef(me.allergies);
  useEffect(() => {
    allergies.current = me.allergies;
  }, [me.allergies]);

  const fail = (e: unknown) => toast(e instanceof ApiError ? e.message : "연결할 수 없어요. 인터넷을 확인해 주세요.");

  const patch = (json: Partial<Record<keyof Me, unknown>>) =>
    queue(() => api<Me>("/api/me", { method: "PATCH", json }))
      .then(setMe)
      .catch(fail);

  useEffect(() => {
    pushState().then(setPush).catch(() => setPush("unsupported"));
  }, []);

  async function togglePush() {
    try {
      if (push === "on") {
        await disablePush();
        setPush("off");
      } else {
        const r = await enablePush();
        setPush(r === "ok" ? "on" : r);
      }
    } catch (e) {
      fail(e);
    }
  }

  async function install() {
    try {
      if (!(await promptInstall())) setGuide(installGuide(navigator.userAgent, navigator.maxTouchPoints));
    } catch (e) {
      fail(e);
    }
  }

  async function changeSchool() {
    if (await ask("학교와 반을 다시 고를까요?", "다시 고르기")) patch({ school: null, grade: null, classNm: null });
  }

  async function removeAccount() {
    const title = me.email ? "회원 탈퇴할까요?" : "데이터를 모두 삭제할까요?";
    const ok = await ask(`${title} 일정·시간표 수정·알림 설정이 지워지고 되돌릴 수 없어요.`, me.email ? "탈퇴하기" : "삭제하기", true);
    if (!ok) return;
    try {
      await api("/api/me", { method: "DELETE" });
    } catch (e) {
      return fail(e);
    }
    await dropPush().catch(() => {});
    cache.clear();
    toastAfterReload(me.email ? "탈퇴가 완료됐어요" : "데이터를 모두 삭제했어요");
    location.replace("/");
  }

  const toggleAllergy = (n: number) => {
    const next = allergies.current.includes(n) ? allergies.current.filter((x) => x !== n) : [...allergies.current, n];
    allergies.current = next; // 응답을 기다리지 않고 바로 반영: 연속 탭이 이전 탭 위에 쌓인다
    setMe({ ...me, allergies: next });
    return patch({ allergies: next });
  };

  return (
    <div className="page">
      <div className="page-head"><h1>설정</h1></div>

      <section className="card">
        <h2>학교</h2>
        <div className="row">
          <div>
            <strong>{me.school?.name}</strong>
            <p className="muted small">{me.grade}학년 {me.classNm}반</p>
          </div>
          <button className="btn" onClick={changeSchool}>바꾸기</button>
        </div>
      </section>

      <section className="card">
        <h2>알레르기</h2>
        <div className="chips">
          {Object.entries(ALLERGENS).map(([n, name]) => (
            <button key={n} className={"chip" + (me.allergies.includes(+n) ? " on warn" : "")} aria-pressed={me.allergies.includes(+n)} onClick={() => toggleAllergy(+n)}>
              {name}
            </button>
          ))}
        </div>
        <label className="toggle">
          <span>알레르기 메뉴 숨기기<br /><span className="muted small">끄면 경고 표시만 해요</span></span>
          <input type="checkbox" role="switch" checked={me.allergyHide} onChange={(e) => patch({ allergyHide: e.target.checked })} />
        </label>
      </section>

      <section className="card">
        <h2>알림</h2>
        {push === "unsupported" && needsIosInstall() && (
          <p className="notice">아이폰은 Safari의 공유 버튼 → <b>홈 화면에 추가</b>로 설치한 뒤 알림을 켤 수 있어요. 설치 전에 아래에서 로그인하면 설정이 그대로 따라와요.</p>
        )}
        {push === "unsupported" && !needsIosInstall() && <p className="notice">이 브라우저는 푸시 알림을 지원하지 않아요.</p>}
        {push === "denied" && <p className="notice">브라우저 설정에서 이 사이트의 알림을 허용해주세요.</p>}
        {push !== "unsupported" && push !== "denied" && (
          <button className={"btn block " + (push === "on" ? "" : "primary")} disabled={push === "loading"} onClick={togglePush}>
            {push === "on" ? "이 기기 알림 끄기" : "이 기기에서 알림 받기"}
          </button>
        )}
        <label className="toggle">
          <span>급식 알림</span>
          <input type="checkbox" role="switch" checked={me.mealTime !== null} onChange={(e) => patch({ mealTime: e.target.checked ? "07:30" : null })} />
        </label>
        {me.mealTime !== null && (
          <label className="field">
            <span className="label">급식 알림 시각</span>
            <input className="input" type="time" value={me.mealTime} onChange={(e) => e.target.value && patch({ mealTime: e.target.value })} />
          </label>
        )}
        <label className="toggle">
          <span>시간표 변동 알림<br /><span className="muted small">하루 세 번 확인해 오늘·다음 수업일이 바뀌면 알려요</span></span>
          <input type="checkbox" role="switch" checked={me.ttAlert ?? true} onChange={(e) => patch({ ttAlert: e.target.checked })} />
        </label>
        <label className="field">
          <span className="label">일정 알림 시각</span>
          <input className="input" type="time" value={me.remindTime} onChange={(e) => e.target.value && patch({ remindTime: e.target.value })} />
        </label>
      </section>

      {!installed() && (
        <section className="card">
          <h2>앱 설치</h2>
          <p className="muted small">홈 화면에 추가하면 앱처럼 바로 열 수 있어요.</p>
          <button className="btn block" onClick={install}>홈 화면에 설치하기</button>
          {guide && <p className="notice" role="status">{guide}</p>}
        </section>
      )}

      <section className="card">
        <h2>캘린더 연동</h2>
        <CalendarLink />
      </section>

      <section className="card">
        <h2>화면 모드</h2>
        <div className="chips" role="radiogroup" aria-label="화면 모드">
          {([["system", "시스템"], ["light", "라이트"], ["dark", "다크"]] as const).map(([v, label]) => (
            <button key={v} role="radio" aria-checked={theme === v} className={"chip" + (theme === v ? " on" : "")} onClick={() => (setTheme(v), setThemeState(v))}>
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>계정</h2>
        {me.email ? (
          <p>{me.email} <span className="badge">로그인됨</span></p>
        ) : (
          <>
            <p className="muted small" style={{ marginBottom: 8 }}>
              로그인하면 기기를 바꿔도 일정과 설정이 따라와요. 로그인하지 않으면 브라우저 데이터를 지울 때 기록이 사라져요.
            </p>
            <GoogleConnect key={theme} />
          </>
        )}
        <button className="btn ghost danger block" onClick={removeAccount}>{me.email ? "회원 탈퇴" : "내 데이터 모두 삭제"}</button>
      </section>
    </div>
  );
}

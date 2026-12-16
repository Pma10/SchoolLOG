import { useEffect, useState } from "react";
import { ApiError, api } from "../api";
import { ask, toast } from "../lib/toast";

type Link = { token: string | null };

/** 캘린더 앱이 내 일정을 구독하는 링크. */
export default function CalendarLink() {
  const [token, setToken] = useState<string | null | undefined>(undefined); // undefined: 불러오는 중
  const fail = (e: unknown) => toast(e instanceof ApiError ? e.message : "연결할 수 없어요. 인터넷을 확인해 주세요.");

  useEffect(() => {
    api<Link>("/api/calendar/link").then((r) => setToken(r.token)).catch(fail);
  }, []);

  const create = () => api<Link>("/api/calendar/link", { method: "POST" }).then((r) => setToken(r.token)).catch(fail);
  const renew = async () => (await ask("새 링크를 만들면 지금 등록해 둔 캘린더는 더 이상 갱신되지 않아요.", "새로 만들기", true)) && create();

  const url = token ? `${location.origin}/api/feed/${token}.ics` : "";
  const local = location.protocol !== "https:";
  const copy = () => navigator.clipboard.writeText(url).then(() => toast("링크를 복사했어요"), () => toast("복사하지 못했어요. 링크를 길게 눌러 복사해 주세요."));

  if (!token) {
    return (
      <>
        <p className="muted small">링크를 한 번 등록하면 적어 둔 수행평가·시험이 캘린더 앱에 따라가요.</p>
        <button className="btn block" disabled={token === undefined} onClick={create}>구독 링크 만들기</button>
      </>
    );
  }

  return (
    <div className="stack">
      <input className="input" readOnly value={url} aria-label="캘린더 구독 링크" onFocus={(e) => e.target.select()} />
      <button className="btn primary block" onClick={copy}>링크 복사</button>
      <a className="btn block" href={url.replace(/^https?:/, "webcal:")}>아이폰 캘린더에서 구독</a>
      <p className="muted small">구글 캘린더는 PC에서 <b>다른 캘린더 + → URL로 추가</b>에 붙여 넣어요. 반영까지 몇 시간에서 하루 넘게 걸릴 수 있어요.</p>
      {local && <p className="notice">지금 주소는 인터넷에서 열리지 않을 수 있어요. 구글 캘린더 등록은 HTTPS로 배포한 뒤에 해 주세요.</p>}
      <p className="muted small">이 링크를 아는 사람은 내 일정과 메모를 볼 수 있어요.</p>
      <button className="btn ghost danger block" onClick={renew}>링크 새로 만들기</button>
    </div>
  );
}

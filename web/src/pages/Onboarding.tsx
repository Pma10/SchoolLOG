import { useState } from "react";
import { api } from "../api";
import GoogleConnect from "../components/GoogleConnect";
import { GOOGLE_CLIENT_ID } from "../lib/google";
import type { Me, School } from "../types";

export default function Onboarding({ onDone }: { onDone: (m: Me) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<School[] | null>(null);
  const [school, setSchool] = useState<School | null>(null);
  const [grade, setGrade] = useState(1);
  const [classNm, setClassNm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<Me | null>(null); // 저장이 끝나면 계정 연결을 물어본다

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      setResults(await api<School[]>(`/api/schools?q=${encodeURIComponent(q.trim())}`));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!school) return;
    setError("");
    setBusy(true);
    try {
      const { office, code, name, kind } = school;
      const me = await api<Me>("/api/me", { method: "PATCH", json: { school: { office, code, name, kind }, grade, classNm: classNm.trim() } });
      // 구글 설정 전인 배포본에서는 빈 단계를 보여주지 않는다
      if (!me.email && (GOOGLE_CLIENT_ID || import.meta.env.DEV)) setSaved(me);
      else onDone(me);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (saved) {
    return (
      <div className="page">
        <h1 className="hero">Google 계정을 연결하시겠어요?</h1>
        <p className="muted">연결하면 휴대폰을 바꾸거나 다른 기기에서도 일정과 설정이 그대로예요. 나중에 설정에서도 연결할 수 있어요.</p>
        <GoogleConnect />
        <button type="button" className="btn ghost block" onClick={() => onDone(saved)}>나중에 할게요</button>
      </div>
    );
  }

  if (school) {
    return (
      <form className="page" onSubmit={save}>
        <h1 className="hero">몇 학년 몇 반인가요?</h1>
        <p className="muted">{school.name}</p>
        <div className="field">
          <span className="label">학년</span>
          <div className="chips" role="radiogroup" aria-label="학년">
            {[1, 2, 3, 4, 5, 6].map((g) => (
              <button type="button" key={g} role="radio" aria-checked={grade === g} className={"chip" + (grade === g ? " on" : "")} onClick={() => setGrade(g)}>
                {g}학년
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          <span className="label">반</span>
          <input className="input" inputMode="numeric" pattern="[0-9]*" maxLength={3} placeholder="예: 3" value={classNm} onChange={(e) => setClassNm(e.target.value)} required />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="stack">
          <button className="btn primary block" disabled={busy || !classNm.trim()}>시작하기</button>
          <button type="button" className="btn ghost block" onClick={() => setSchool(null)}>학교 다시 고르기</button>
        </div>
      </form>
    );
  }

  return (
    <div className="page">
      <img className="logo" src="/icon-192.png" alt="SchoolLOG" width={88} height={88} />
      <h1 className="hero">우리 학교를 찾아볼까요?</h1>
      <p className="muted">로그인 없이 바로 시작할 수 있어요.</p>
      <form className="searchbar" onSubmit={search}>
        <input className="input" type="search" placeholder="학교 이름 (2글자 이상)" value={q} onChange={(e) => setQ(e.target.value)} aria-label="학교 이름" autoFocus />
        <button className="btn primary" disabled={busy || q.trim().length < 2}>검색</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {results && results.length === 0 && <p className="muted">검색 결과가 없어요. 학교 이름을 다시 확인해주세요.</p>}
      <ul className="list">
        {results?.map((s) => (
          <li key={s.office + s.code}>
            <button className="list-item" onClick={() => setSchool(s)}>
              <strong>{s.name}</strong>
              <span className="muted small">{s.kind} · {s.address}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

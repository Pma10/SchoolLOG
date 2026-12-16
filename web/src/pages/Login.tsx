import { useState } from "react";
import { api } from "../api";
import type { Me } from "../types";

/** 로그인과 회원가입. 아이디·비밀번호 규칙은 서버가 검사해 알려준다. */
export default function Login({ onDone }: { onDone: (m: Me) => void }) {
  const [signup, setSignup] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (signup && password !== again) return setError("비밀번호가 서로 달라요");
    setError("");
    setBusy(true);
    try {
      onDone(await api<Me>(signup ? "/api/signup" : "/api/login", { method: "POST", json: { username, password } }));
    } catch (err) {
      setError(err instanceof TypeError ? "연결할 수 없어요. 인터넷을 확인해 주세요." : (err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="page" onSubmit={submit}>
      <img className="logo" src="/icon-192.png" alt="SchoolLOG" width={88} height={88} />
      <h1 className="hero">{signup ? "계정 만들기" : "로그인"}</h1>
      <p className="muted">급식, 시간표, 수행평가를 한 곳에서.</p>
      <label className="field">
        <span className="label">아이디</span>
        <input className="input" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} placeholder={signup ? "영문·숫자·_ 4~20자" : ""} value={username} onChange={(e) => setUsername(e.target.value)} required />
      </label>
      <label className="field">
        <span className="label">비밀번호</span>
        <input className="input" type="password" name="password" autoComplete={signup ? "new-password" : "current-password"} maxLength={128} placeholder={signup ? "8자 이상" : ""} value={password} onChange={(e) => setPassword(e.target.value)} required />
      </label>
      {signup && (
        <>
          <label className="field">
            <span className="label">비밀번호 확인</span>
            <input className="input" type="password" autoComplete="new-password" maxLength={128} value={again} onChange={(e) => setAgain(e.target.value)} required />
          </label>
          <p className="muted small">비밀번호를 잊으면 찾을 방법이 없으니 꼭 기억해 두세요.</p>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="stack">
        <button className="btn primary block" disabled={busy}>{signup ? "가입하고 시작하기" : "로그인"}</button>
        <button type="button" className="btn ghost block" onClick={() => (setSignup(!signup), setError(""))}>
          {signup ? "이미 계정이 있어요" : "처음이에요 (회원가입)"}
        </button>
      </div>
    </form>
  );
}

import { useEffect, useState } from "react";
import { api } from "../api";
import type { Me } from "../types";

type Mode = "login" | "signup" | "reset";

/** 로그인, 회원가입, 비밀번호 찾기. 아이디·비밀번호 규칙은 서버가 검사해 알려준다. */
export default function Login({ onDone }: { onDone: (m: Me) => void }) {
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState(""); // 인증번호를 보낸 주소
  const [wait, setWait] = useState(0); // 다시 보내기까지 남은 초
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const signup = mode === "signup";
  const reset = mode === "reset";

  useEffect(() => {
    if (!wait) return;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const fail = (err: unknown) => setError(err instanceof TypeError ? "연결할 수 없어요. 인터넷을 확인해 주세요." : (err as Error).message);

  function switchTo(next: Mode) {
    setMode(next);
    setError("");
    setCode("");
    setPassword("");
    setAgain("");
    setSentTo("");
    setWait(0);
  }

  async function requestCode() {
    setError("");
    setBusy(true);
    try {
      await api(reset ? "/api/password/code" : "/api/email/code", { method: "POST", json: { email } });
      setSentTo(email.trim());
      setWait(60);
    } catch (err) {
      fail(err);
    }
    setBusy(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if ((signup || reset) && password !== again) return setError("비밀번호가 서로 달라요");
    setError("");
    setBusy(true);
    try {
      const me = reset
        ? await api<Me>("/api/password/reset", { method: "POST", json: { email, code, password } })
        : await api<Me>(signup ? "/api/signup" : "/api/login", { method: "POST", json: signup ? { username, password, email, code } : { username, password } });
      onDone(me);
    } catch (err) {
      fail(err);
      setBusy(false);
    }
  }

  return (
    <form className="page" onSubmit={submit}>
      <img className="logo" src="/icon-192.png" alt="SchoolLOG" width={88} height={88} />
      <h1 className="hero">{signup ? "계정 만들기" : reset ? "비밀번호 찾기" : "로그인"}</h1>
      <p className="muted">{reset ? "가입한 이메일로 인증번호를 받아 새 비밀번호를 정해요." : "급식, 시간표, 수행평가를 한 곳에서."}</p>
      {(signup || reset) && (
        <>
          <label className="field">
            <span className="label">{reset ? "가입한 이메일" : "이메일"}</span>
            <div className="searchbar">
              <input className="input" type="email" name="email" autoComplete="email" autoCapitalize="none" maxLength={254} placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <button type="button" className="btn" disabled={busy || wait > 0 || !email.includes("@")} onClick={requestCode}>
                {wait > 0 ? `${wait}초` : sentTo ? "다시 받기" : "인증번호 받기"}
              </button>
            </div>
          </label>
          <label className="field">
            <span className="label">인증번호</span>
            <input className="input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="메일로 받은 6자리" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required />
          </label>
          {sentTo && <p className="notice" role="status">{sentTo}로 메일을 보냈어요. 안 보이면 스팸함도 확인해 주세요.</p>}
        </>
      )}
      {!reset && (
        <label className="field">
          <span className="label">아이디</span>
          <input className="input" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} placeholder={signup ? "영문·숫자·_ 4~20자" : ""} value={username} onChange={(e) => setUsername(e.target.value)} required />
        </label>
      )}
      <label className="field">
        <span className="label">{reset ? "새 비밀번호" : "비밀번호"}</span>
        <input className="input" type="password" name="password" autoComplete={signup || reset ? "new-password" : "current-password"} maxLength={128} placeholder={signup || reset ? "8자 이상" : ""} value={password} onChange={(e) => setPassword(e.target.value)} required />
      </label>
      {(signup || reset) && (
        <>
          <label className="field">
            <span className="label">{reset ? "새 비밀번호 확인" : "비밀번호 확인"}</span>
            <input className="input" type="password" autoComplete="new-password" maxLength={128} value={again} onChange={(e) => setAgain(e.target.value)} required />
          </label>
          {signup && <p className="muted small">비밀번호는 나중에 설정에서 바꿀 수 있어요.</p>}
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="stack">
        <button className="btn primary block" disabled={busy}>{signup ? "가입하고 시작하기" : reset ? "비밀번호 바꾸기" : "로그인"}</button>
        {mode === "login" && (
          <button type="button" className="btn ghost block" onClick={() => switchTo("reset")}>비밀번호를 잊었어요</button>
        )}
        <button type="button" className="btn ghost block" onClick={() => switchTo(mode === "signup" ? "login" : "signup")}>
          {mode === "login" ? "처음이에요 (회원가입)" : mode === "signup" ? "이미 계정이 있어요" : "로그인으로"}
        </button>
      </div>
    </form>
  );
}

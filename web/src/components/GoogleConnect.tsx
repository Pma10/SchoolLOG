import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { GOOGLE_CLIENT_ID, renderGoogleButton } from "../lib/google";

/** 구글 로그인 버튼. 성공하면 계정 데이터를 새로 받도록 앱을 다시 연다. */
export default function GoogleConnect() {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !ref.current) return;
    renderGoogleButton(ref.current, (credential) =>
      api("/api/auth/google", { method: "POST", json: { credential } })
        .then(() => location.reload())
        .catch((e: Error) => setError(e.message)),
    ).catch((e: Error) => setError(e.message));
  }, []);

  if (!GOOGLE_CLIENT_ID) return <p className="muted small">구글 로그인이 아직 설정되지 않았어요.</p>;
  return (
    <>
      <div ref={ref} className="google-btn" />
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

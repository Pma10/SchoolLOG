export type SendMail = (to: string, subject: string, text: string, html?: string) => Promise<void>;

/** Resend로 보낸다. 키가 없으면 개발에서는 서버 화면에 출력하고, 운영에서는 실패한다. */
export function makeMailer(apiKey: string, from: string, production: boolean, fetchImpl: typeof fetch = fetch): SendMail {
  return async (to, subject, text, html) => {
    if (!apiKey) {
      if (production) throw new Error("RESEND_API_KEY가 없어 메일을 보낼 수 없어요");
      console.log(`[메일 미설정] ${to}: ${subject}\n${text}`);
      return;
    }
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to, subject, text, html }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Resend HTTP ${res.status}: ${await res.text()}`);
  };
}

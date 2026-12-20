export type Mail = { subject: string; text: string; html: string };

const IGNORE = "직접 요청하지 않았다면 이 메일은 무시해도 돼요.";
const FONT = "-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif";

/** 메일 앱은 CSS를 거의 안 읽어 표와 인라인 스타일로 짠다. preview는 받은편지함에 보이는 한 줄. */
const layout = (preview: string, title: string, content: string) => `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f0fc;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f0fc;font-family:${FONT};">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border-radius:24px;overflow:hidden;">
    <tr><td style="background:#8b5cf6;padding:20px 32px;">
      <span style="display:inline-block;width:28px;height:28px;line-height:28px;border-radius:8px;background:#ffffff;color:#8b5cf6;font-size:18px;font-weight:700;text-align:center;vertical-align:middle;">✓</span>
      <span style="margin-left:10px;color:#ffffff;font-size:18px;font-weight:700;vertical-align:middle;">SchoolLOG</span>
    </td></tr>
    <tr><td style="padding:32px 32px 28px;color:#1c1c1e;">
      <h1 style="margin:0 0 20px;font-size:22px;line-height:1.35;">${title}</h1>
      ${content}
    </td></tr>
    <tr><td style="padding:16px 32px 24px;border-top:1px solid #eeeaf7;color:#8a8a90;font-size:12px;line-height:1.6;">
      ${IGNORE}<br>급식·시간표·수행평가를 한 곳에서, SchoolLOG
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`;

const paragraph = (text: string) => `<p style="margin:0;font-size:15px;line-height:1.7;color:#48484e;">${text}</p>`;

const codeBox = (code: string, minutes: number, action: string) =>
  `<div style="margin:0 0 20px;padding:22px 12px;border-radius:16px;background:#f3eeff;text-align:center;font-size:36px;font-weight:700;letter-spacing:10px;color:#6d28d9;">${code}</div>
      ${paragraph(`${action}<br><b style="color:#1c1c1e;">${minutes}분</b> 동안만 쓸 수 있어요.`)}`;

export const codeMail = (code: string, minutes: number): Mail => ({
  subject: "[SchoolLOG] 인증번호",
  text: `인증번호는 ${code} 예요. ${minutes}분 안에 입력해 주세요.\n${IGNORE}`,
  html: layout(
    `인증번호 ${code} · ${minutes}분 안에 입력해 주세요`,
    "가입 인증번호를 알려드려요",
    codeBox(code, minutes, "가입 화면에 이 번호를 입력해 주세요."),
  ),
});

export const resetMail = (code: string, minutes: number): Mail => ({
  subject: "[SchoolLOG] 비밀번호 재설정",
  text: `비밀번호 재설정 번호는 ${code} 예요. ${minutes}분 안에 입력해 주세요.\n${IGNORE}`,
  html: layout(
    `비밀번호 재설정 번호 ${code} · ${minutes}분 안에 입력해 주세요`,
    "비밀번호를 다시 정할 수 있어요",
    codeBox(code, minutes, "비밀번호 찾기 화면에 이 번호를 입력해 주세요."),
  ),
});

export const changeMail = (code: string, minutes: number): Mail => ({
  subject: "[SchoolLOG] 이메일 변경 인증번호",
  text: `이메일 변경 번호는 ${code} 예요. ${minutes}분 안에 입력해 주세요.\n${IGNORE}`,
  html: layout(
    `이메일 변경 번호 ${code} · ${minutes}분 안에 입력해 주세요`,
    "새 이메일을 확인해 주세요",
    codeBox(code, minutes, "이메일 변경 화면에 이 번호를 입력해 주세요."),
  ),
});

export const existsMail = (): Mail => ({
  subject: "[SchoolLOG] 이미 가입한 이메일이에요",
  text: `이 주소로 이미 가입한 계정이 있어요. 아이디로 로그인해 주세요.\n${IGNORE}`,
  html: layout(
    "이 주소로 이미 가입한 계정이 있어요",
    "이미 가입한 이메일이에요",
    paragraph("이 주소로 만든 계정이 이미 있어요. 가입하지 않고 아이디로 로그인해 주세요."),
  ),
});

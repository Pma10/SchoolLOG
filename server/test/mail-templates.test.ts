import { describe, expect, it } from "vitest";
import { changeMail, codeMail, existsMail, resetMail } from "../src/mail-templates";

describe("메일 서식", () => {
  it("인증 메일은 서식과 글자 본문 모두에 번호와 유효 시간을 담는다", () => {
    const m = codeMail("012345", 10);
    for (const body of [m.html, m.text]) {
      expect(body).toContain("012345");
      expect(body).toContain("10분");
    }
  });

  it("비밀번호 재설정 메일도 번호와 유효 시간을 담는다", () => {
    const m = resetMail("654321", 10);
    for (const body of [m.html, m.text]) {
      expect(body).toContain("654321");
      expect(body).toContain("10분");
    }
    expect(m.subject).toContain("비밀번호");
  });

  it("이메일 변경 메일도 번호와 유효 시간을 담는다", () => {
    const m = changeMail("234567", 10);
    for (const body of [m.html, m.text]) {
      expect(body).toContain("234567");
      expect(body).toContain("10분");
    }
    expect(m.subject).toContain("이메일");
  });

  it("바깥 주소의 그림이나 스타일을 불러오지 않는다 (메일 앱이 막거나 추적처럼 보인다)", () => {
    for (const m of [codeMail("012345", 10), resetMail("654321", 10), changeMail("234567", 10), existsMail()]) expect(m.html).not.toMatch(/<img|<link|https?:\/\//i);
  });

  it("이미 가입한 안내에는 번호가 없다", () => {
    const m = existsMail();
    expect(m.text).toContain("이미 가입");
    expect(m.text).not.toMatch(/\d{6}/);
  });
});

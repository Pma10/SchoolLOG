import type { Kind } from "../types";
import { addDays, toYmd } from "./dates";

export type QuickDraft = { date: string; kind: Kind; subject: string; title: string };

const SUBJECTS = [
  "국어", "영어", "수학", "과학", "사회", "역사", "한국사", "물리", "화학", "생물", "지구과학",
  "기술", "가정", "음악", "미술", "체육", "정보", "컴퓨터", "프로그래밍", "도덕", "윤리",
  "경제", "정치", "지리", "일본어", "중국어", "한문", "진로", "창체", "동아리",
];
const WD = "월화수목금토일";

const validDate = (y: number, m: number, d: number): string | null => {
  const x = new Date(y, m - 1, d);
  return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d ? toYmd(x) : null;
};

/** "내일 수학 수행평가" 같은 한 줄을 일정 초안으로 바꾼다. 못 알아본 부분은 제목으로 남긴다. */
export function parseQuick(input: string, now: Date): QuickDraft {
  const text = input.split("\n")[0]!.trim();
  const today = toYmd(now);
  let rest = text;
  let date = today;
  let found = false;

  const take = (re: RegExp, resolve: (m: RegExpExecArray) => string | null) => {
    if (found) return;
    const m = re.exec(rest);
    const d = m && resolve(m);
    if (!m || !d) return;
    found = true;
    date = d;
    rest = (rest.slice(0, m.index) + " " + rest.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim();
  };

  take(/(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})/, (m) => validDate(+m[1]!, +m[2]!, +m[3]!));
  take(/(오늘|내일|모레)/, (m) => toYmd(addDays(now, m[1] === "오늘" ? 0 : m[1] === "내일" ? 1 : 2)));
  take(/(다음\s*주\s*)?([월화수목금토일])요일/, (m) => {
    const idx = WD.indexOf(m[2]!);
    const dow = now.getDay();
    const mon = addDays(now, dow === 0 ? -6 : 1 - dow);
    return toYmd(addDays(mon, (m[1] ? 7 : 0) + idx));
  });
  const monthDay = (m: RegExpExecArray) => {
    const thisYear = validDate(now.getFullYear(), +m[1]!, +m[2]!);
    if (!thisYear) return null;
    return thisYear < today ? validDate(now.getFullYear() + 1, +m[1]!, +m[2]!) : thisYear;
  };
  take(/(\d{1,2})\s*월\s*(\d{1,2})\s*일?/, monthDay);
  take(/(\d{1,2})\s*[/.]\s*(\d{1,2})/, monthDay);

  const kind: Kind = /수행/.test(text) ? "수행평가"
    : /시험|고사|학평|모의고사/.test(text) ? "시험"
    : /과제|숙제|제출|보고서/.test(text) ? "과제"
    : "기타";
  const subject = /\[([^\]]{1,10})\]/.exec(text)?.[1]?.trim() || SUBJECTS.find((s) => text.includes(s)) || "";
  return { date, kind, subject, title: rest.slice(0, 100).trim() };
}

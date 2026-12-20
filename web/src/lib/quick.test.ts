import { describe, expect, it } from "vitest";
import { parseQuick } from "./quick";

const wed = new Date(2026, 11, 16, 9, 0); // 2026-12-16 수요일

describe("한 줄 일정 파싱", () => {
  it("상대 날짜와 과목·종류를 뽑고 날짜 표현은 제목에서 뺀다", () => {
    expect(parseQuick("내일 수학 수행평가", wed)).toEqual({
      date: "2026-12-17", kind: "수행평가", subject: "수학", title: "수학 수행평가",
    });
  });

  it("지난 날짜의 월·일은 내년으로 넘긴다", () => {
    const d = parseQuick("10월 24일 영어 중간고사", wed);
    expect(d.date).toBe("2027-10-24");
    expect(d.kind).toBe("시험");
    expect(d.subject).toBe("영어");
    expect(d.title).toBe("영어 중간고사");
  });

  it("연도가 있는 날짜·대괄호 과목·과제 키워드", () => {
    expect(parseQuick("2026-12-21 [과학] 실험 보고서 제출", wed)).toEqual({
      date: "2026-12-21", kind: "과제", subject: "과학", title: "[과학] 실험 보고서 제출",
    });
  });

  it("슬래시 날짜와 요일", () => {
    expect(parseQuick("12/18 체육", wed)).toMatchObject({ date: "2026-12-18", kind: "기타", subject: "체육" });
    expect(parseQuick("금요일 수학 시험", wed)).toMatchObject({ date: "2026-12-18", kind: "시험", subject: "수학" });
    expect(parseQuick("다음 주 화요일 국어 수행", wed)).toMatchObject({ date: "2026-12-22", kind: "수행평가", subject: "국어" });
  });

  it("날짜가 없으면 오늘, 잘못된 날짜는 거르지 않는다", () => {
    const d = parseQuick("13월 40일 수학 시험", wed);
    expect(d.date).toBe("2026-12-16");
    expect(d.title).toBe("13월 40일 수학 시험");
  });
});

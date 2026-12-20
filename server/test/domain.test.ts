import { describe, expect, it } from "vitest";
import { markConflicts, parseDishes } from "../src/domain/allergy";
import { toMeals } from "../src/domain/meal";
import { applyOverrides, toLessons } from "../src/domain/timetable";

describe("parseDishes", () => {
  it("메뉴별 끝 괄호의 알레르기 번호를 분리한다", () => {
    expect(parseDishes("백미밥<br/>돈까스 (1.2.5.6.10.15)<br/>김치 (9)")).toEqual([
      { name: "백미밥", allergens: [] },
      { name: "돈까스", allergens: [1, 2, 5, 6, 10, 15] },
      { name: "김치", allergens: [9] },
    ]);
  });

  it("숫자가 아닌 괄호는 이름에 남긴다", () => {
    expect(parseDishes("(친환경)쌀밥<br/>샐러드(국산)(5)")).toEqual([
      { name: "(친환경)쌀밥", allergens: [] },
      { name: "샐러드(국산)", allergens: [5] },
    ]);
  });

  it("빈 문자열은 빈 배열", () => {
    expect(parseDishes("")).toEqual([]);
  });
});

describe("markConflicts", () => {
  it("내 알레르기와 겹치는 메뉴만 conflict", () => {
    const r = markConflicts(parseDishes("돈까스 (10)<br/>밥"), [10]);
    expect(r.map((d) => d.conflict)).toEqual([true, false]);
  });
});

describe("toMeals", () => {
  it("나이스 행을 Meal로 변환한다", () => {
    const meals = toMeals([
      {
        MLSV_YMD: "20261216",
        MMEAL_SC_CODE: "2",
        DDISH_NM: "밥<br/>국 (5)",
        CAL_INFO: "850.5 Kcal",
        NTR_INFO: "탄수화물(g) : 90<br/>단백질(g) : 30",
        ORPLC_INFO: "쌀 : 국내산<br/>김치 : 국내산",
      },
    ]);
    expect(meals).toEqual([
      {
        date: "2026-12-16",
        mealType: 2,
        dishes: [
          { name: "밥", allergens: [] },
          { name: "국", allergens: [5] },
        ],
        kcal: "850.5 Kcal",
        nutrients: "탄수화물(g) : 90\n단백질(g) : 30",
        origin: "쌀 : 국내산\n김치 : 국내산",
      },
    ]);
  });

  it("영양·원산지 정보가 없으면 null", () => {
    expect(toMeals([{ MLSV_YMD: "20261216", MMEAL_SC_CODE: "2", DDISH_NM: "밥" }])[0]).toMatchObject({ kcal: null, nutrients: null, origin: null });
  });

  it("빈 입력은 빈 배열", () => {
    expect(toMeals([])).toEqual([]);
  });
});

describe("timetable", () => {
  const lessons = toLessons([
    { ALL_TI_YMD: "20261216", PERIO: "3", ITRT_CNTNT: "수학" },
    { ALL_TI_YMD: "20261216", PERIO: "4", ITRT_CNTNT: "영어" },
    { ALL_TI_YMD: "20261217", PERIO: "3", ITRT_CNTNT: "국어" },
  ]);

  it("toLessons는 날짜와 교시를 변환한다", () => {
    expect(lessons[0]).toEqual({ date: "2026-12-16", period: 3, subject: "수학" });
  });

  it("override는 해당 요일·교시만 바꾸고 overridden 표시", () => {
    // 2026-12-16은 수요일(3)
    const r = applyOverrides(lessons, [{ weekday: 3, period: 3, subject: "물리" }]);
    expect(r).toEqual([
      { date: "2026-12-16", period: 3, subject: "물리", overridden: true },
      { date: "2026-12-16", period: 4, subject: "영어", overridden: false },
      { date: "2026-12-17", period: 3, subject: "국어", overridden: false },
    ]);
  });
});

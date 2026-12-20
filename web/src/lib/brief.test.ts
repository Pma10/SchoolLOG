import { describe, expect, it } from "vitest";
import { buildBrief, greeting } from "./brief";
import type { Dish, Event, Lesson, Meal, Weather } from "../types";

const wed = (h = 8, m = 30) => new Date(2026, 11, 16, h, m); // 2026-12-16 수요일
const sat = new Date(2026, 11, 19, 9, 0);

const wx = (o: Partial<Weather> = {}): Weather => ({
  tempC: 14, minC: 9, maxC: 18, code: 3, rainChance: 10, rainMm: 0, raining: false, rainHours: [], place: "가상특별시", ...o,
});
const text = (items: { text: string }[], i: number) => items[i]?.text;

describe("날씨 줄", () => {
  it("비가 올 시간대와 우산을 알려준다", () => {
    const [w] = buildBrief({ now: wed(), weather: wx({ rainChance: 80, rainHours: [14, 15, 16] }) });
    expect(w).toEqual({ icon: "☔", text: "오후 2~5시에 비가 올 것 같아요 (강수확률 80%). 우산 챙기세요 · 9°~18°", tone: "warn" });
  });

  it("오전과 오후에 걸치면 양쪽을 표시한다", () => {
    const [w] = buildBrief({ now: wed(), weather: wx({ rainHours: [11, 12, 13] }) });
    expect(w!.text).toContain("오전 11시~오후 2시에");
  });

  it("이미 지나간 비는 무시한다", () => {
    const [w] = buildBrief({ now: wed(18, 0), weather: wx({ rainChance: 80, rainHours: [14, 15] }) });
    expect(w!.text).toContain("비 소식 없어요");
  });

  it("지금 비가 오면 바로 알린다", () => {
    const [w] = buildBrief({ now: wed(), weather: wx({ raining: true }) });
    expect(w!.text).toBe("지금 비가 오고 있어요. 우산 챙기세요 · 9°~18°");
  });

  it("시간대는 없지만 확률이 높으면 가능성을 알린다", () => {
    const [w] = buildBrief({ now: wed(), weather: wx({ rainChance: 60 }) });
    expect(w!.text).toBe("비 올 가능성이 60%예요. 접이식 우산을 챙겨요 · 9°~18°");
  });

  it("비가 없으면 날씨와 기온을 알린다", () => {
    const [w] = buildBrief({ now: wed(), weather: wx({ code: 0 }) });
    expect(w).toEqual({ icon: "☀️", text: "비 소식 없어요 · 맑음 14° (최저 9° / 최고 18°)" });
  });

  it("눈이면 '비' 대신 '눈'", () => {
    const [w] = buildBrief({ now: wed(), weather: wx({ code: 73, rainHours: [10] }) });
    expect(w!.text).toContain("눈이 올 것 같아요");
  });

  it("날씨를 아직 못 받았으면(undefined·null) 줄을 만들지 않는다", () => {
    expect(buildBrief({ now: wed() })).toEqual([]);
    expect(buildBrief({ now: wed(), weather: null })).toEqual([]);
  });
});

const ev = (date: string, kind: Event["kind"], subject: string, title: string): Event => ({ id: date + title, date, kind, subject, title, memo: "", remindDaysBefore: null });

describe("일정 줄", () => {
  it("오늘·가까운 일정을 날짜 표현과 함께 알린다 (3일 밖은 제외)", () => {
    const items = buildBrief({
      now: wed(),
      events: [ev("2026-12-18", "시험", "영어", "중간고사"), ev("2026-12-16", "수행평가", "수학", "미적분 서술형"), ev("2026-12-20", "과제", "국어", "독후감")],
    });
    expect(items[0]).toEqual({ icon: "📝", text: "오늘 수행평가 수학 미적분 서술형 · 모레 시험 영어 중간고사", tone: "warn" });
  });

  it("없으면 없다고 알린다", () => {
    expect(buildBrief({ now: wed(), events: [] })[0]).toEqual({ icon: "✅", text: "앞으로 3일 안에 등록된 일정이 없어요" });
  });

  it("4개 이상이면 세 개만 보이고 '외 N개'", () => {
    const events = [1, 2, 3, 4].map((n) => ev("2026-12-17", "과제", "국어", "과제" + n));
    expect(buildBrief({ now: wed(), events })[0]!.text.endsWith("외 1개")).toBe(true);
  });
});

const dish = (name: string, conflict = false): Dish => ({ name, allergens: [], conflict });
const lunch = (...d: Dish[]): Meal => ({ date: "2026-12-16", mealType: 2, kcal: null, dishes: d });
const menu = lunch(dish("현미밥"), dish("미역국"), dish("돈까스", true), dish("배추김치"), dish("요구르트"));

describe("급식 줄", () => {
  it("밥·김치 같은 기본 반찬은 빼고 주요 메뉴를 보여준다, 알레르기는 따로 경고", () => {
    const items = buildBrief({ now: wed(), meals: [menu], allergyHide: false });
    expect(items).toEqual([
      { icon: "🍱", text: "중식: 미역국, 돈까스 외 3개" },
      { icon: "⚠️", text: "알레르기 주의: 돈까스", tone: "warn" },
    ]);
  });

  it("숨기기를 켰으면 알레르기 메뉴는 목록에서 빠지지만 경고는 남는다", () => {
    const items = buildBrief({ now: wed(), meals: [menu], allergyHide: true });
    expect(items.map((i) => i.text)).toEqual(["중식: 미역국 외 3개", "알레르기 주의: 돈까스"]);
  });

  it("주요 메뉴가 3개를 넘으면 3개까지", () => {
    const m = lunch(dish("A찌개"), dish("B볶음"), dish("C전"), dish("D무침"), dish("E구이"));
    expect(text(buildBrief({ now: wed(), meals: [m] }), 0)).toBe("중식: A찌개, B볶음, C전 외 2개");
  });

  it("평일에 급식이 없으면 안내하고, 주말이면 줄을 만들지 않는다", () => {
    expect(buildBrief({ now: wed(), meals: [] })[0]).toEqual({ icon: "🍱", text: "오늘은 급식 정보가 없어요" });
    expect(buildBrief({ now: sat, meals: [] })).toEqual([]);
  });

  it("휴일이면 급식·시간표 줄을 넣지 않는다", () => {
    expect(buildBrief({ now: wed(), holiday: true, meals: [], lessons: [] })).toEqual([]);
    const items = buildBrief({ now: wed(), holiday: true, events: [], meals: [menu], lessons: lessons("국어") });
    expect(items.map((i) => i.icon)).toEqual(["✅"]);
  });
});

const lessons = (...s: string[]): Lesson[] => s.map((subject, i) => ({ date: "2026-12-16", period: i + 1, subject, overridden: false }));

describe("시간표 줄", () => {
  it("교시 수와 과목을 짧게", () => {
    expect(buildBrief({ now: wed(), lessons: lessons("국어", "수학", "영어") })[0]).toEqual({ icon: "📚", text: "3교시 · 국어 · 수학 · 영어" });
  });

  it("교시 순서를 지킨다", () => {
    const l = lessons("국어", "수학").reverse();
    expect(text(buildBrief({ now: wed(), lessons: l }), 0)).toBe("2교시 · 국어 · 수학");
  });

  it("수업이 없으면 평일/주말에 맞게 안내", () => {
    expect(text(buildBrief({ now: wed(), lessons: [] }), 0)).toBe("오늘 시간표가 없어요");
    expect(text(buildBrief({ now: sat, lessons: [] }), 0)).toBe("주말이에요, 수업이 없어요");
  });

  it("viewDate가 다음 등교일이면 그 날 기준으로 안내한다", () => {
    const fri = new Date(2026, 11, 18, 18, 0);
    const items = buildBrief({ now: fri, viewDate: "2026-12-21", meals: [], lessons: [] });
    expect(items.map((i) => i.text)).toEqual(["월요일은 급식 정보가 없어요", "월요일 시간표가 없어요"]);
  });
});

describe("greeting", () => {
  it("시간대별 인사", () => {
    expect(greeting(wed(8))).toBe("좋은 아침이에요");
    expect(greeting(wed(14))).toBe("오늘도 힘내요");
    expect(greeting(wed(20))).toBe("오늘 하루 수고했어요");
  });
});

describe("순서", () => {
  it("날씨 → 일정 → 급식 → 시간표", () => {
    const items = buildBrief({ now: wed(), weather: wx(), events: [], meals: [menu], lessons: lessons("국어") });
    expect(items.map((i) => i.icon)).toEqual(["☁️", "✅", "🍱", "⚠️", "📚"]);
  });
});

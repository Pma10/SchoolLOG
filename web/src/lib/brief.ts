import { MEAL_NAMES, type Event, type Lesson, type Meal, type Weather } from "../types";
import { addDays, dayLabel, parseYmd, toYmd } from "./dates";

export type BriefItem = { icon: string; text: string; tone?: "warn" };

/** undefined는 "아직 불러오는 중/실패"라 해당 줄을 만들지 않는다. */
export type BriefInput = {
  now: Date;
  /** 화면에 보여줄 날짜(YYYY-MM-DD). 없으면 오늘. 급식·시간표 요일과 빈 화면 문구에 쓴다. */
  viewDate?: string;
  weather?: Weather | null;
  events?: Event[];
  meals?: Meal[];
  lessons?: Lesson[];
  allergyHide?: boolean;
  holiday?: boolean;
};

export const greeting = (now: Date) => {
  const h = now.getHours();
  return h < 11 ? "좋은 아침이에요" : h < 17 ? "오늘도 힘내요" : "오늘 하루 수고했어요";
};

const SNOW = [71, 73, 75, 77, 85, 86];
const hourLabel = (h: number) => (h >= 24 ? "밤 12시" : h === 0 ? "오전 12시" : h < 12 ? `오전 ${h}시` : h === 12 ? "오후 12시" : `오후 ${h - 12}시`);

function hourRange(hours: number[]) {
  const from = hourLabel(hours[0]!);
  const to = hourLabel(hours[hours.length - 1]! + 1);
  return from.slice(0, 2) === to.slice(0, 2) ? `${from.slice(0, -1)}~${to.slice(3)}` : `${from}~${to}`;
}

function weatherItem(w: Weather, now: Date): BriefItem {
  const temp = `${w.minC}°~${w.maxC}°`;
  const snow = SNOW.includes(w.code);
  const p = snow ? "눈" : "비";
  const i = snow ? "이" : "가";
  const advice = snow ? "길이 미끄러울 수 있어요" : "우산 챙기세요";
  const icon = snow ? "❄️" : "☔";

  if (w.raining) return { icon, text: `지금 ${p}${i} 오고 있어요. ${advice} · ${temp}`, tone: "warn" };
  const upcoming = w.rainHours.filter((h) => h >= now.getHours());
  if (upcoming.length) {
    return { icon, text: `${hourRange(upcoming)}에 ${p}${i} 올 것 같아요 (강수확률 ${w.rainChance}%). ${advice} · ${temp}`, tone: "warn" };
  }
  if (!w.rainHours.length && w.rainChance >= 40) {
    return { icon, text: `${p} 올 가능성이 ${w.rainChance}%예요. ${snow ? "따뜻하게 입어요" : "접이식 우산을 챙겨요"} · ${temp}` };
  }
  const [dryIcon, label] = w.code <= 1 ? ["☀️", w.code === 0 ? "맑음" : "대체로 맑음"] : w.code === 2 ? ["⛅", "구름 조금"] : w.code === 45 || w.code === 48 ? ["🌫️", "안개"] : ["☁️", "흐림"];
  return { icon: dryIcon, text: `${p} 소식 없어요 · ${label} ${w.tempC}° (최저 ${w.minC}° / 최고 ${w.maxC}°)` };
}

const PRIORITY: Record<Event["kind"], number> = { 수행평가: 0, 시험: 1, 과제: 2, 기타: 3 };
const DAY = ["오늘", "내일", "모레", "3일 뒤"];

function eventsItem(events: Event[], now: Date): BriefItem {
  const today = toYmd(now);
  const limit = toYmd(addDays(now, 3));
  const near = events
    .filter((e) => e.date >= today && e.date <= limit)
    .sort((a, b) => a.date.localeCompare(b.date) || PRIORITY[a.kind] - PRIORITY[b.kind]);
  if (!near.length) return { icon: "✅", text: "앞으로 3일 안에 등록된 일정이 없어요" };

  const when = (e: Event) => DAY[Math.round((parseYmd(e.date).getTime() - parseYmd(today).getTime()) / 864e5)];
  const parts = near.slice(0, 3).map((e) => `${when(e)} ${e.kind} ${[e.subject, e.title].filter(Boolean).join(" ")}`);
  const urgent = near.some((e) => e.date === today && (e.kind === "수행평가" || e.kind === "시험"));
  return { icon: "📝", text: parts.join(" · ") + (near.length > 3 ? ` 외 ${near.length - 3}개` : ""), ...(urgent && { tone: "warn" as const }) };
}

const BASIC = /(밥|김치|깍두기|단무지|우유|요구르트|요거트)$/; // 매일 나오는 기본 찬은 요약에서 뺀다

function mealItems(meals: Meal[], hide: boolean, weekend: boolean, label: string): BriefItem[] {
  const meal = meals.find((m) => m.mealType === 2) ?? meals[0];
  if (!meal) return weekend ? [] : [{ icon: "🍱", text: `${label}은 급식 정보가 없어요` }];

  const shown = hide ? meal.dishes.filter((d) => !d.conflict) : meal.dishes;
  const main = shown.filter((d) => !BASIC.test(d.name));
  const picked = (main.length ? main : shown).slice(0, 3);
  const rest = shown.length - picked.length;
  const items: BriefItem[] = [{ icon: "🍱", text: `${MEAL_NAMES[meal.mealType]}: ${picked.map((d) => d.name).join(", ")}${rest > 0 ? ` 외 ${rest}개` : ""}` }];
  const bad = meal.dishes.filter((d) => d.conflict);
  if (bad.length) items.push({ icon: "⚠️", text: `알레르기 주의: ${bad.map((d) => d.name).join(", ")}`, tone: "warn" });
  return items;
}

function lessonItem(lessons: Lesson[], weekend: boolean, label: string): BriefItem {
  if (!lessons.length) return weekend ? { icon: "🎉", text: "주말이에요, 수업이 없어요" } : { icon: "📚", text: `${label} 시간표가 없어요` };
  const sorted = [...lessons].sort((a, b) => a.period - b.period);
  return { icon: "📚", text: `${Math.max(...sorted.map((l) => l.period))}교시 · ${sorted.map((l) => l.subject).join(" · ")}` };
}

/** 오늘 브리프: 날씨 → 일정 → 급식 → 시간표 순. */
export function buildBrief({ now, viewDate, weather, events, meals, lessons, allergyHide = false, holiday = false }: BriefInput): BriefItem[] {
  const shown = viewDate ?? toYmd(now);
  const day = parseYmd(shown);
  const weekend = day.getDay() === 0 || day.getDay() === 6;
  const label = dayLabel(shown, now);
  return [
    ...(weather ? [weatherItem(weather, now)] : []),
    ...(events ? [eventsItem(events, now)] : []),
    ...(meals && !holiday ? mealItems(meals, allergyHide, weekend, label) : []),
    ...(lessons && !holiday ? [lessonItem(lessons, weekend, label)] : []),
  ];
}

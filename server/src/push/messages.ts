import type { Dish } from "../domain/allergy";
import type { Event } from "../routes/events";

/** 겹치는 메뉴는 목록에서 빼고 경고 줄로 따로 알린다. 메뉴가 없으면 null. */
export function mealMessage(dishes: (Dish & { conflict: boolean })[]): { title: string; body: string } | null {
  if (!dishes.length) return null;
  const safe = dishes.filter((d) => !d.conflict).map((d) => d.name);
  const bad = dishes.filter((d) => d.conflict).map((d) => d.name);
  const lines = [safe.join(", "), bad.length ? `⚠ 알레르기: ${bad.join(", ")}` : ""].filter(Boolean);
  return { title: "오늘 급식", body: lines.join("\n") };
}

export function eventMessage(e: Event, daysBefore: number): { title: string; body: string } {
  return {
    title: `${e.kind} ${daysBefore === 0 ? "D-DAY" : `D-${daysBefore}`}`,
    body: `${e.subject} ${e.title}`.trim(),
  };
}

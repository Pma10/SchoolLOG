export const ALLERGENS: Record<number, string> = {
  1: "난류", 2: "우유", 3: "메밀", 4: "땅콩", 5: "대두", 6: "밀",
  7: "고등어", 8: "게", 9: "새우", 10: "돼지고기", 11: "복숭아", 12: "토마토",
  13: "아황산류", 14: "호두", 15: "닭고기", 16: "쇠고기", 17: "오징어", 18: "조개류",
};

export type Dish = { name: string; allergens: number[] };

/** 나이스 DDISH_NM("밥<br/>돈까스 (1.2.5)")을 메뉴 목록으로. 끝의 숫자 괄호만 알레르기로 본다. */
export function parseDishes(raw: string): Dish[] {
  return raw
    .split(/<br\s*\/?>/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = s.match(/^(.*?)\s*\(([\d.]+)\)$/);
      if (!m) return { name: s, allergens: [] };
      return {
        name: m[1]!,
        allergens: m[2]!.split(".").filter(Boolean).map(Number),
      };
    });
}

export function markConflicts(dishes: Dish[], mine: number[]): (Dish & { conflict: boolean })[] {
  return dishes.map((d) => ({ ...d, conflict: d.allergens.some((a) => mine.includes(a)) }));
}

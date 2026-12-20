import type { NeisRow } from "../neis/types";
import { parseDishes, type Dish } from "./allergy";

export type Meal = {
  date: string;
  mealType: 1 | 2 | 3;
  dishes: Dish[];
  kcal: string | null;
  nutrients: string | null;
  origin: string | null;
};

export const ymd = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;

const text = (raw?: string) => raw?.replace(/<br\s*\/?>/gi, "\n").trim() || null;

export function toMeals(rows: NeisRow[]): Meal[] {
  return rows.map((r) => ({
    date: ymd(r.MLSV_YMD ?? ""),
    mealType: Number(r.MMEAL_SC_CODE) as 1 | 2 | 3,
    dishes: parseDishes(r.DDISH_NM ?? ""),
    kcal: r.CAL_INFO || null,
    nutrients: text(r.NTR_INFO),
    origin: text(r.ORPLC_INFO),
  }));
}

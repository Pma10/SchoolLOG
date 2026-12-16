import { z } from "zod";

export const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "날짜 형식은 YYYY-MM-DD예요")
  .refine((s) => !Number.isNaN(Date.parse(s)), "올바른 날짜가 아니에요");

const MAX_DAYS = 45;

/** from/to 쿼리를 검증한다. to >= from, 양 끝 포함 최대 45일. */
export function parseRange(q: unknown): { from: string; to: string } {
  return z
    .object({ from: dateStr, to: dateStr })
    .refine(({ from, to }) => {
      const days = (Date.parse(to) - Date.parse(from)) / 864e5 + 1;
      return days >= 1 && days <= MAX_DAYS;
    }, `조회 기간은 최대 ${MAX_DAYS}일이에요`)
    .parse(q);
}

export const compact = (d: string) => d.replaceAll("-", "");

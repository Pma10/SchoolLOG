export type School = { office: string; code: string; name: string; kind: string; address: string };

export type Me = {
  id: string;
  username?: string | null; // 예전에 기기에 저장해 둔 값에는 없다
  googleSub: string | null;
  email: string | null;
  school: Pick<School, "office" | "code" | "name" | "kind"> | null;
  grade: number | null;
  classNm: string | null;
  allergies: number[];
  allergyHide: boolean;
  mealTime: string | null;
  remindTime: string;
  periodStart?: string; // 1교시 시작 시각. 예전에 기기에 저장해 둔 값에는 없다
  weatherAlert?: boolean; // 날씨 알림. 예전에 기기에 저장해 둔 값에는 없다
  scheduleAlert?: boolean; // 학사일정 알림. 예전에 기기에 저장해 둔 값에는 없다
  briefTime?: string | null; // 아침 브리핑 시각. 예전에 기기에 저장해 둔 값에는 없다
  ttAlert?: boolean; // 시간표 변동 알림. 예전에 기기에 저장해 둔 값에는 없다
  teachers?: Record<string, string>; // 과목 → 선생님. 예전에 기기에 저장해 둔 값에는 없다
};

export type Dish = { name: string; allergens: number[]; conflict: boolean };
export type Meal = {
  date: string;
  mealType: 1 | 2 | 3;
  dishes: Dish[];
  kcal: string | null;
  nutrients?: string | null;
  origin?: string | null;
};
export type Lesson = { date: string; period: number; subject: string; overridden: boolean };

export const KINDS = ["수행평가", "시험", "과제", "기타"] as const;
export type Kind = (typeof KINDS)[number];
export type Event = {
  id: string;
  date: string;
  kind: Kind;
  subject: string;
  title: string;
  memo: string;
  remindDaysBefore: number | null;
  pending?: boolean; // 오프라인에서 저장해 둔 일정
};

export type SchoolEvent = { date: string; name: string; holiday: boolean };

export type PublicToday = {
  school: { name: string; kind: string };
  date: string;
  meals: Meal[];
  lessons: { date: string; period: number; subject: string }[];
  schedule: SchoolEvent[];
};

export type Weather = {
  tempC: number;
  minC: number;
  maxC: number;
  code: number; // WMO 날씨 코드
  rainChance: number;
  rainMm: number;
  raining: boolean;
  rainHours: number[];
  place: string;
};

export const ALLERGENS: Record<number, string> = {
  1: "난류", 2: "우유", 3: "메밀", 4: "땅콩", 5: "대두", 6: "밀",
  7: "고등어", 8: "게", 9: "새우", 10: "돼지고기", 11: "복숭아", 12: "토마토",
  13: "아황산류", 14: "호두", 15: "닭고기", 16: "쇠고기", 17: "오징어", 18: "조개류",
};

export const MEAL_NAMES = { 1: "조식", 2: "중식", 3: "석식" } as const;

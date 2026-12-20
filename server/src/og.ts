import type { PublicTodayData } from "./public-today";

export type OgMeta = { title: string; description: string; image: string; url: string };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** 카톡 미리보기 문구. 급식·시간표·학사일정을 한 줄로 요약한다. */
export function ogMeta(data: PublicTodayData, grade: number | string, classNm: string, url: string, image: string): OgMeta {
  const lunch = data.meals.find((m) => m.mealType === 2) ?? data.meals[0];
  const meal = lunch
    ? `${lunch.dishes.slice(0, 3).map((d) => d.name).join(", ")}${lunch.dishes.length > 3 ? ` 외 ${lunch.dishes.length - 3}개` : ""}`
    : "급식 정보 없음";
  const lessons = [...data.lessons].sort((a, b) => a.period - b.period);
  const timetable = lessons.length ? `${lessons.length}교시 · ${lessons.slice(0, 4).map((l) => l.subject).join(", ")}` : "시간표 없음";
  const schedule = data.schedule.map((e) => e.name).join(" · ");
  const description = [`급식: ${meal}`, `시간표: ${timetable}`, ...(schedule ? [schedule] : [])].join(" · ");
  return {
    title: `${data.school.name} ${grade}학년 ${classNm}반 ${data.date.slice(5).replace("-", "/")}`,
    description: description.slice(0, 160),
    image,
    url,
  };
}

/** index.html의 기본 메타를 미리보기용 메타로 바꾼다. */
export function injectOg(html: string, meta: OgMeta): string {
  const tags = [
    `<meta name="description" content="${esc(meta.description)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="SchoolLOG" />`,
    `<meta property="og:title" content="${esc(meta.title)}" />`,
    `<meta property="og:description" content="${esc(meta.description)}" />`,
    `<meta property="og:image" content="${esc(meta.image)}" />`,
    `<meta property="og:url" content="${esc(meta.url)}" />`,
  ].join("\n    ");
  return html
    .replace(/<meta\s+name="description"[^>]*>\s*/gi, "")
    .replace(/<meta\s+property="og:[^"]*"[^>]*>\s*/gi, "")
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(meta.title)}</title>`)
    .replace(/<\/head>/i, `    ${tags}\n  </head>`);
}

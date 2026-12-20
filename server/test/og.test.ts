import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { injectOg, ogMeta } from "../src/og";
import type { PublicTodayData } from "../src/public-today";
import { testDeps } from "./helpers";

const sample: PublicTodayData = {
  school: { name: "예시고등학교", kind: "고등학교" },
  date: "2026-12-17",
  meals: [{
    date: "2026-12-17", mealType: 2, kcal: null, nutrients: null, origin: null,
    dishes: [
      { name: "밥", allergens: [], conflict: false },
      { name: "돈까스", allergens: [10], conflict: false },
      { name: "김치", allergens: [], conflict: false },
      { name: "우유", allergens: [2], conflict: false },
    ],
  }],
  lessons: [{ date: "2026-12-17", period: 1, subject: "수학" }, { date: "2026-12-17", period: 2, subject: "영어" }],
  schedule: [{ date: "2026-12-17", name: "체육대회", holiday: false }],
};

describe("공개 페이지 미리보기", () => {
  it("급식·시간표·학사일정을 한 줄로 요약한다", () => {
    const m = ogMeta(sample, 2, "3", "https://x/s/a", "https://x/og.png");
    expect(m.title).toBe("예시고등학교 2학년 3반 12/17");
    expect(m.description).toBe("급식: 밥, 돈까스, 김치 외 1개 · 시간표: 2교시 · 수학, 영어 · 체육대회");
    expect(m.image).toBe("https://x/og.png");
  });

  it("메타 태그를 바꿔 끼우고 HTML 문자를 이스케이프한다", () => {
    const html = `<!doctype html><html><head><title>SchoolLOG</title><meta name="description" content="old" /><meta property="og:title" content="old" /></head><body></body></html>`;
    const out = injectOg(html, { title: 'A & "B"', description: "<script>", image: "https://x/i.png", url: "https://x/u" });
    expect(out).toContain("<title>A &amp; &quot;B&quot;</title>");
    expect(out).toContain('<meta property="og:title" content="A &amp; &quot;B&quot;" />');
    expect(out).toContain('<meta name="description" content="&lt;script&gt;" />');
    expect(out.match(/property="og:title"/g)).toHaveLength(1);
    expect(out).not.toContain("old");
  });

  it("공개 주소 요청에 동적 메타가 든 HTML을 돌려준다", async () => {
    const dir = await mkdtemp(join(tmpdir(), "schoollog-og-"));
    await writeFile(join(dir, "index.html"), `<!doctype html><html><head><title>SchoolLOG</title></head><body><div id="root"></div></body></html>`);
    try {
      const neis = async (endpoint: string) => {
        if (endpoint === "schoolInfo") return [{ SCHUL_NM: "예시고등학교", SCHUL_KND_SC_NM: "고등학교" }];
        if (endpoint === "mealServiceDietInfo") return [{ MLSV_YMD: "20261217", MMEAL_SC_CODE: "2", DDISH_NM: "밥<br/>돈까스" }];
        if (endpoint === "hisTimetable") return [{ ALL_TI_YMD: "20261217", PERIO: "1", ITRT_CNTNT: "수학" }];
        return [];
      };
      const app = buildApp(await testDeps({ webDist: dir, neis: neis as any }));
      const res = await app.request("/s/Z10/0000000/2/3?date=2026-12-17");
      expect(res.status).toBe(200);
      const html = await res.text();
      expect(html).toContain("<title>예시고등학교 2학년 3반 12/17</title>");
      expect(html).toContain("급식: 밥, 돈까스");
      expect(html).toContain("시간표: 1교시 · 수학");
      expect(html).toContain('property="og:image" content="http://localhost/og.png"');
      expect(html).toContain('<div id="root"></div>');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("학교를 못 찾거나 주소가 이상하면 기본 HTML로 넘긴다", async () => {
    const dir = await mkdtemp(join(tmpdir(), "schoollog-og-"));
    await writeFile(join(dir, "index.html"), "<html><head><title>SchoolLOG</title></head><body></body></html>");
    try {
      const app = buildApp(await testDeps({ webDist: dir, neis: async () => [] }));
      const res = await app.request("/s/Z10/0000000/2/3");
      expect(res.status).toBe(200);
      expect(await res.text()).toContain("<title>SchoolLOG</title>");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Hono } from "hono";
import { ZodError } from "zod";
import type { AppDeps } from "../app";
import { injectOg, ogMeta } from "../og";
import { getPublicToday, publicParams } from "../public-today";
import { dateStr } from "./range";

/** 공개 페이지(/s/...)의 HTML. 카톡 등 미리보기 크롤러가 읽을 수 있게 동적 메타 태그를 넣는다. */
export function publicPageRoutes(deps: AppDeps) {
  const r = new Hono();
  const webDist = deps.webDist!;
  let template: Promise<string> | null = null;
  const load = () => (template ??= readFile(join(webDist, "index.html"), "utf8"));

  r.get("/s/:office/:code/:grade/:classNm", async (c) => {
    const html = await load();
    try {
      const p = publicParams.parse(c.req.param());
      const date = dateStr.optional().parse(c.req.query("date"));
      const data = await getPublicToday(deps, { ...p, date });
      if (!data) return c.html(html);
      // 터널 뒤에서는 요청이 http로 들어오므로 외부에서 보이는 주소로 맞춘다
      const url = new URL(c.req.url);
      const proto = c.req.header("x-forwarded-proto")?.split(",")[0]?.trim() || url.protocol.replace(":", "");
      const host = c.req.header("x-forwarded-host") || c.req.header("host") || url.host;
      const origin = `${proto}://${host}`;
      const path = `/s/${encodeURIComponent(p.office)}/${encodeURIComponent(p.code)}/${p.grade}/${encodeURIComponent(p.classNm)}${date ? `?date=${date}` : ""}`;
      const meta = ogMeta(data, p.grade, p.classNm, origin + path, `${origin}/og.png`);
      return c.html(injectOg(html, meta), 200, { "cache-control": "public, max-age=300" });
    } catch (e) {
      if (!(e instanceof ZodError)) console.error("public page meta failed", e);
      return c.html(html);
    }
  });

  return r;
}

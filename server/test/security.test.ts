import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { purgeCache } from "../src/neis/cache";
import { testDeps } from "./helpers";

describe("교차 사이트 요청 차단", () => {
  const signup = (username: string, headers: Record<string, string> = {}) => ({
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ username, password: "password1" }),
  });

  it("다른 사이트에서 온 POST는 403이고 쿠키를 심지 않는다", async () => {
    const app = buildApp(await testDeps());
    const res = await app.request("/api/signup", signup("cross", { "sec-fetch-site": "cross-site" }));
    expect(res.status).toBe(403);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("같은 사이트(same-origin)와 헤더 없는 요청은 통과", async () => {
    const app = buildApp(await testDeps());
    expect((await app.request("/api/signup", signup("same", { "sec-fetch-site": "same-origin" }))).status).toBe(200);
    expect((await app.request("/api/signup", signup("plain"))).status).toBe(200);
  });

  it("GET은 교차 사이트라도 막지 않는다", async () => {
    const app = buildApp(await testDeps());
    expect((await app.request("/api/health", { headers: { "sec-fetch-site": "cross-site" } })).status).toBe(200);
  });
});

describe("학교 검색 남용 방지", () => {
  it("검색어는 30자까지", async () => {
    const app = buildApp(await testDeps());
    expect((await app.request("/api/schools?q=" + "가".repeat(31))).status).toBe(400);
    expect((await app.request("/api/schools?q=" + "가".repeat(30))).status).toBe(200);
  });

  it("같은 IP가 분당 120회를 넘기면 429", async () => {
    const app = buildApp(await testDeps());
    const hit = (ip: string) => app.request("/api/schools?q=" + encodeURIComponent("가나"), { headers: { "x-forwarded-for": ip } });
    for (let i = 0; i < 120; i++) expect((await hit("1.1.1.1")).status).toBe(200);
    expect((await hit("1.1.1.1")).status).toBe(429);
    expect((await hit("2.2.2.2")).status).toBe(200);
  });
});

describe("purgeCache", () => {
  it("30일 지난 캐시만 지운다", async () => {
    const { db } = await testDeps();
    await db.query("insert into neis_cache(key, payload, fetched_at) values ('old','[]', now() - interval '31 days'), ('new','[]', now())");
    await purgeCache(db, 30);
    const keys = (await db.query("select key from neis_cache")).rows.map((r) => r.key);
    expect(keys).toEqual(["new"]);
  });
});

import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { migrate } from "../src/db";
import { testDeps } from "./helpers";

describe("db", () => {
  it("migrate는 두 번 실행해도 에러가 없고 테이블이 생긴다", async () => {
    const deps = await testDeps();
    await migrate(deps.db);
    const { rows } = await deps.db.query(
      "select to_regclass('owners') as o, to_regclass('sent_log') as s",
    );
    expect(rows[0].o).not.toBeNull();
    expect(rows[0].s).not.toBeNull();
  });

  it("date 컬럼은 문자열 YYYY-MM-DD로 읽힌다", async () => {
    const deps = await testDeps();
    const { rows } = await deps.db.query("select '2026-12-16'::date as d");
    expect(rows[0].d).toBe("2026-12-16");
  });
});

describe("app", () => {
  it("GET /api/health는 200 {ok:true}", async () => {
    const app = buildApp(await testDeps());
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("없는 /api 주소는 JSON 404", async () => {
    const app = buildApp(await testDeps());
    const res = await app.request("/api/nope");
    expect(res.status).toBe(404);
    expect(typeof (await res.json()).error).toBe("string");
  });
});

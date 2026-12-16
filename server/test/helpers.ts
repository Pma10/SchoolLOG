import type { Hono } from "hono";
import { createPool, migrate } from "../src/db";
import type { AppDeps } from "../src/app";

const url =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/schoollog_test";
const pool = createPool(url);
let migrated = false;

/** 테스트용 의존성: 테스트 DB를 비우고 가짜 나이스/구글을 꽂는다. */
export async function testDeps(overrides: Partial<AppDeps> = {}): Promise<AppDeps> {
  if (!migrated) {
    await migrate(pool);
    migrated = true;
  }
  await pool.query(
    "truncate owners, push_subs, events, timetable_overrides, neis_cache, sent_log, tt_snapshot cascade",
  );
  return {
    db: pool,
    neis: async () => [],
    verifyGoogle: async () => {
      throw new Error("not configured");
    },
    secureCookie: false,
    vapidPublicKey: "test-public-key",
    weather: {
      geocode: async () => null,
      forecast: async () => {
        throw new Error("not configured");
      },
    },
    ...overrides,
  };
}

/** 쿠키를 유지하는 작은 클라이언트. */
export function client(app: Hono) {
  let cookie = "";
  return {
    get cookie() {
      return cookie;
    },
    set cookie(v: string) {
      cookie = v;
    },
    async req(path: string, init: { method?: string; json?: unknown } = {}) {
      const headers: Record<string, string> = {};
      if (cookie) headers.cookie = cookie;
      if (init.json !== undefined) headers["content-type"] = "application/json";
      const res = await app.request(path, {
        method: init.method ?? "GET",
        headers,
        body: init.json !== undefined ? JSON.stringify(init.json) : undefined,
      });
      const set = res.headers.get("set-cookie");
      if (set) cookie = set.split(";")[0]!;
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : null };
    },
  };
}

let seq = 0;
/** 새 계정을 만들어 c를 로그인 상태로 만든다. */
export const signup = (c: ReturnType<typeof client>, username = `user${++seq}`) =>
  c.req("/api/signup", { method: "POST", json: { username, password: "password1" } });

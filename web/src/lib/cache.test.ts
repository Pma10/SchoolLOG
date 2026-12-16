import { describe, expect, it } from "vitest";
import { ApiError } from "../api";
import { makeCache, prefetch, revalidate } from "./cache";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const me = { school: { code: "1" }, allergies: [1] };
const ok = (v: unknown) => async () => v;
const fail = (e: Error) => async () => {
  throw e;
};

describe("makeCache", () => {
  it("저장한 값을 다시 읽고, 없으면 undefined", () => {
    const c = makeCache(memory());
    c.set("/a", [1]);
    expect(c.get("/a")).toEqual([1]);
    expect(c.get("/b")).toBeUndefined();
  });

  it("최대 개수를 넘으면 가장 오래전에 저장한 것부터 버린다", () => {
    const c = makeCache(memory(), 2);
    c.set("/a", 1);
    c.set("/b", 2);
    c.set("/a", 3); // 다시 저장하면 최신이 된다
    c.set("/c", 4);
    expect([c.get("/a"), c.get("/b"), c.get("/c")]).toEqual([3, undefined, 4]);
  });

  it("내 설정(학교·알레르기 등)이 바뀌면 저장한 데이터를 비운다", () => {
    const c = makeCache(memory());
    c.setMe(me);
    c.set("/a", 1);
    c.setMe({ ...me });
    expect(c.get("/a")).toBe(1);
    c.setMe({ ...me, allergies: [1, 2] });
    expect(c.get("/a")).toBeUndefined();
    expect(c.getMe()).toEqual({ ...me, allergies: [1, 2] });
  });

  it("clear는 내 정보까지 모두 지운다(탈퇴)", () => {
    const c = makeCache(memory());
    c.setMe(me);
    c.set("/a", 1);
    c.clear();
    expect([c.get("/a"), c.getMe()]).toEqual([undefined, undefined]);
  });

  it("저장소가 깨졌거나 가득 차도 앱은 동작한다", () => {
    const broken = makeCache({ getItem: () => "{oops", setItem: () => { throw new Error("QuotaExceeded"); } });
    expect(() => broken.set("/a", 1)).not.toThrow();
    expect(broken.get("/a")).toBeUndefined();
    expect(broken.getMe()).toBeUndefined();
  });
});

describe("revalidate", () => {
  it("성공하면 저장하고 돌려준다", async () => {
    const c = makeCache(memory());
    expect(await revalidate(c, "/a", ok([1]))).toEqual({ data: [1], error: "" });
    expect(c.get("/a")).toEqual([1]);
  });

  it("네트워크·서버 오류면 저장해 둔 값을 보여준다", async () => {
    const c = makeCache(memory());
    c.set("/a", [1]);
    expect(await revalidate(c, "/a", fail(new TypeError("Failed to fetch")))).toEqual({ data: [1], error: "" });
    expect(await revalidate(c, "/a", fail(new ApiError(502, "x")))).toEqual({ data: [1], error: "" });
  });

  it("저장해 둔 값이 없으면 오류를 그대로 알린다", async () => {
    const c = makeCache(memory());
    expect(await revalidate(c, "/a", fail(new ApiError(502, "나이스 오류")))).toEqual({ data: null, error: "나이스 오류" });
  });

  it("연결이 끊겨 받은 적 없는 데이터는 한국어로 안내한다", async () => {
    const r = await revalidate(makeCache(memory()), "/a", fail(new TypeError("Failed to fetch")));
    expect(r.error).toBe("연결할 수 없어요. 인터넷을 확인해 주세요.");
  });

  it("4xx는 저장해 둔 값을 지우고 오류를 알린다", async () => {
    const c = makeCache(memory());
    c.set("/a", [1]);
    expect(await revalidate(c, "/a", fail(new ApiError(409, "학교를 먼저 선택해주세요")))).toEqual({ data: null, error: "학교를 먼저 선택해주세요" });
    expect(c.get("/a")).toBeUndefined();
  });
});

describe("prefetch", () => {
  it("저장해 둔 적 없을 때만 미리 받아 둔다", async () => {
    const c = makeCache(memory());
    let calls = 0;
    const get = async () => [++calls];
    await prefetch(c, "/a", get);
    await prefetch(c, "/a", get);
    expect([calls, c.get("/a")]).toEqual([1, [1]]);
  });
});

import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { cached } from "../src/neis/cache";
import { NeisError, makeNeisFetcher, timetableEndpoint } from "../src/neis/client";
import { testDeps } from "./helpers";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("makeNeisFetcher", () => {
  it("row 배열을 돌려주고 KEY/Type을 붙여 호출한다", async () => {
    const f = vi.fn(async () =>
      json({ schoolInfo: [{ head: [{ list_total_count: 1 }] }, { row: [{ SCHUL_NM: "예시고등학교" }] }] }),
    );
    const rows = await makeNeisFetcher("K", f as unknown as typeof fetch)("schoolInfo", { SCHUL_NM: "예시" });
    expect(rows).toEqual([{ SCHUL_NM: "예시고등학교" }]);
    const url = new URL((f.mock.calls[0] as unknown as [URL])[0]);
    expect(url.pathname).toBe("/hub/schoolInfo");
    expect(url.searchParams.get("KEY")).toBe("K");
    expect(url.searchParams.get("Type")).toBe("json");
    expect(url.searchParams.get("SCHUL_NM")).toBe("예시");
  });

  it("INFO-200(데이터 없음)은 빈 배열", async () => {
    const f = async () => json({ RESULT: { CODE: "INFO-200", MESSAGE: "해당하는 데이터가 없습니다." } });
    expect(await makeNeisFetcher("K", f as unknown as typeof fetch)("mealServiceDietInfo", {})).toEqual([]);
  });

  it("에러 코드와 HTTP 실패는 NeisError", async () => {
    const bad = async () => json({ RESULT: { CODE: "ERROR-300", MESSAGE: "필수 값이 누락" } });
    await expect(makeNeisFetcher("K", bad as unknown as typeof fetch)("schoolInfo", {})).rejects.toBeInstanceOf(NeisError);
    const http = async () => new Response("x", { status: 500 });
    await expect(makeNeisFetcher("K", http as unknown as typeof fetch)("schoolInfo", {})).rejects.toBeInstanceOf(NeisError);
  });

  it("네트워크 오류도 NeisError", async () => {
    const boom = async () => {
      throw new TypeError("fetch failed");
    };
    await expect(makeNeisFetcher("K", boom as unknown as typeof fetch)("schoolInfo", {})).rejects.toBeInstanceOf(NeisError);
  });
});

describe("cached", () => {
  it("신선하면 load는 한 번만", async () => {
    const { db } = await testDeps();
    const load = vi.fn(async () => ({ n: 1 }));
    await cached(db, "k", 60_000, load);
    expect(await cached(db, "k", 60_000, load)).toEqual({ n: 1 });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("만료됐는데 load가 실패하면 이전 값을 돌려준다", async () => {
    const { db } = await testDeps();
    await cached(db, "k", 60_000, async () => ({ n: 1 }));
    const r = await cached(db, "k", 0, async () => {
      throw new NeisError("down");
    });
    expect(r).toEqual({ n: 1 });
  });

  it("캐시 없이 실패하면 throw", async () => {
    const { db } = await testDeps();
    await expect(
      cached(db, "none", 60_000, async () => {
        throw new NeisError("down");
      }),
    ).rejects.toBeInstanceOf(NeisError);
  });
});

describe("timetableEndpoint", () => {
  it("학교 종류별 엔드포인트", () => {
    expect(timetableEndpoint("초등학교")).toBe("elsTimetable");
    expect(timetableEndpoint("중학교")).toBe("misTimetable");
    expect(timetableEndpoint("고등학교")).toBe("hisTimetable");
    expect(timetableEndpoint("특수학교")).toBe("spsTimetable");
  });
});

describe("GET /api/schools", () => {
  const row = {
    ATPT_OFCDC_SC_CODE: "Z10",
    SD_SCHUL_CODE: "0000000",
    SCHUL_NM: "예시고등학교",
    SCHUL_KND_SC_NM: "고등학교",
    ORG_RDNMA: "가상특별시 예시구 견본로 1",
  };

  it("검색 결과를 변환해 돌려준다", async () => {
    const neis = vi.fn(async () => [row]);
    const app = buildApp(await testDeps({ neis }));
    const res = await app.request("/api/schools?q=" + encodeURIComponent("예시"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      { office: "Z10", code: "0000000", name: "예시고등학교", kind: "고등학교", address: row.ORG_RDNMA },
    ]);
    expect(neis).toHaveBeenCalledWith("schoolInfo", { SCHUL_NM: "예시" });
  });

  it("검색어가 2자 미만이면 400", async () => {
    const app = buildApp(await testDeps());
    expect((await app.request("/api/schools?q=a")).status).toBe(400);
  });

  it("나이스가 실패하면 502", async () => {
    const app = buildApp(
      await testDeps({
        neis: async () => {
          throw new NeisError("down");
        },
      }),
    );
    const res = await app.request("/api/schools?q=" + encodeURIComponent("예시"));
    expect(res.status).toBe(502);
    expect(typeof (await res.json()).error).toBe("string");
  });
});

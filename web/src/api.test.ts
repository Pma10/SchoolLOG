import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "./api";

afterEach(() => vi.unstubAllGlobals());

describe("api", () => {
  it("비정상 응답이면 서버의 error 메시지를 담은 ApiError를 던진다", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error: "학교를 먼저 선택해주세요" }), { status: 409 }));
    const err = await api<ApiError>("/api/meals").catch((e: unknown) => e as ApiError);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(409);
    expect(err.message).toBe("학교를 먼저 선택해주세요");
  });

  it("본문이 JSON이 아니면 기본 메시지", async () => {
    vi.stubGlobal("fetch", async () => new Response("bad gateway", { status: 502 }));
    const err = await api<ApiError>("/api/x").catch((e: unknown) => e as ApiError);
    expect(err.message).toBe("요청에 실패했어요");
  });

  it("json 옵션은 본문과 content-type으로, 쿠키는 항상 포함", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal("fetch", f);
    expect(await api("/api/me", { method: "PATCH", json: { grade: 2 } })).toEqual({ ok: true });
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.body).toBe('{"grade":2}');
    expect(init.credentials).toBe("include");
    expect((init.headers as Record<string, string>)["content-type"]).toBe("application/json");
  });

  it("204는 undefined", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 204 }));
    expect(await api("/api/events/1", { method: "DELETE" })).toBeUndefined();
  });

  it("401이면 앱이 로그인 화면으로 갈 수 있게 알린다", async () => {
    const dispatch = vi.fn();
    vi.stubGlobal("dispatchEvent", dispatch);
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 401 }));
    await api("/api/events").catch(() => {});
    expect(dispatch.mock.calls.map(([e]) => (e as Event).type)).toEqual(["sl:unauthorized"]);
  });
});

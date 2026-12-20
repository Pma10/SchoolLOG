import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../api";
import { makeOutbox } from "./outbox";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const draft = { date: "2026-12-17", kind: "수행평가" as const, subject: "수학", title: "서술형", memo: "", remindDaysBefore: 1 };

describe("오프라인 일정함", () => {
  it("계정별로 저장하고 다른 계정에는 보이지 않는다", () => {
    const box = makeOutbox(memory());
    box.add("a", draft);
    box.add("b", { ...draft, title: "B 일정" });
    expect(box.load("a").map((e) => e.title)).toEqual(["서술형"]);
    expect(box.load("b").map((e) => e.title)).toEqual(["B 일정"]);
  });

  it("온라인이 되면 보낸 것만 지우고 나머지는 남긴다", async () => {
    const box = makeOutbox(memory());
    box.add("a", draft);
    const post = vi.fn(async () => {});
    expect(await box.flush("a", post)).toEqual({ sent: 1, left: 0 });
    expect(post).toHaveBeenCalledWith(expect.objectContaining(draft));
    expect(box.load("a")).toEqual([]);
  });

  it("네트워크 오류면 남겨 두고, 4xx면 다시 보내도 소용없으니 버린다", async () => {
    const box = makeOutbox(memory());
    box.add("a", draft);
    box.add("a", { ...draft, title: "두 번째" });
    const netFail = vi.fn(async () => { throw new TypeError("Failed to fetch"); });
    expect(await box.flush("a", netFail)).toEqual({ sent: 0, left: 2 });
    expect(box.load("a")).toHaveLength(2);

    const post = vi.fn(async (e: { title: string }) => {
      if (e.title === "서술형") throw new ApiError(400, "잘못된 요청");
    });
    expect(await box.flush("a", post)).toEqual({ sent: 1, left: 0 });
    expect(box.load("a")).toEqual([]);
  });
});

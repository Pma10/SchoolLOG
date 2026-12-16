import { describe, expect, it } from "vitest";
import { makeQueue } from "./queue";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("makeQueue", () => {
  it("느린 작업이 먼저 와도 호출 순서대로 끝난다", async () => {
    const run = makeQueue();
    const done: number[] = [];
    await Promise.all([
      run(async () => (await sleep(30), done.push(1))),
      run(async () => (await sleep(1), done.push(2))),
      run(async () => done.push(3)),
    ]);
    expect(done).toEqual([1, 2, 3]);
  });

  it("앞 작업이 실패해도 다음 작업은 실행되고, 실패는 호출자에게 전달된다", async () => {
    const run = makeQueue();
    const first = run(async () => {
      throw new Error("boom");
    });
    const second = run(async () => "ok");
    await expect(first).rejects.toThrow("boom");
    await expect(second).resolves.toBe("ok");
  });
});

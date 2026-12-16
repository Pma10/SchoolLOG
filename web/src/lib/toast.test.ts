import { describe, expect, it } from "vitest";
import { answer, ask, getToast, toast } from "./toast";

describe("toast", () => {
  it("ask는 사용자의 답을 돌려주고 토스트를 닫는다", async () => {
    const yes = ask("삭제할까요?", "삭제");
    expect(getToast()).toMatchObject({ message: "삭제할까요?", confirm: "삭제" });
    answer(true);
    expect(await yes).toBe(true);
    expect(getToast()).toBeNull();

    const no = ask("삭제할까요?", "삭제");
    answer(false);
    expect(await no).toBe(false);
  });

  it("다른 토스트가 뜨면 기다리던 확인은 취소로 처리한다", async () => {
    const first = ask("A?", "네");
    toast("B");
    expect(await first).toBe(false);
    expect(getToast()).toEqual({ message: "B" });
  });
});

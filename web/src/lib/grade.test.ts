import { describe, expect, it } from "vitest";
import { gradesFor } from "./grade";

describe("학교별 학년", () => {
  it("초등학교·특수학교는 1~6학년, 중·고등학교는 1~3학년", () => {
    expect(gradesFor("초등학교")).toEqual([1, 2, 3, 4, 5, 6]);
    expect(gradesFor("특수학교")).toEqual([1, 2, 3, 4, 5, 6]);
    expect(gradesFor("중학교")).toEqual([1, 2, 3]);
    expect(gradesFor("고등학교")).toEqual([1, 2, 3]);
  });
});

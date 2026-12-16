import { describe, expect, it } from "vitest";
import { teacherKey } from "./teacher";

describe("teacherKey", () => {
  it("보강·시험 표시와 별표가 붙어도 같은 과목으로 본다", () => {
    for (const s of ["데이터베이스 구현", "* 데이터베이스 구현", "기말고사[보강]* 데이터베이스 구현", "[보강]데이터베이스 구현"])
      expect(teacherKey(s)).toBe("데이터베이스 구현");
    expect(teacherKey(" 영어Ⅱ ")).toBe("영어Ⅱ");
  });

  it("표시만 있는 이름은 그대로 둔다", () => {
    expect(teacherKey("[자습]")).toBe("[자습]");
  });
});

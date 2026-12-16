import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { client, testDeps } from "./helpers";

const fakeGoogle = async (cred: string) => ({ sub: cred, email: `${cred}@x.com` });

async function setup() {
  const app = buildApp(await testDeps({ verifyGoogle: fakeGoogle }));
  const c = client(app);
  await c.req("/api/session", { method: "POST" });
  return { app, c };
}
const save = (c: ReturnType<typeof client>, teachers: unknown) => c.req("/api/me", { method: "PATCH", json: { teachers } });

describe("과목별 선생님 이름", () => {
  it("저장해 두고 다시 읽는다. 빈 이름은 지운 것으로 본다", async () => {
    const { c } = await setup();
    expect((await c.req("/api/me")).body.teachers).toEqual({});

    await save(c, { 수학: " 김선생 ", 영어: "이선생" });
    expect((await c.req("/api/me")).body.teachers).toEqual({ 수학: "김선생", 영어: "이선생" });

    await save(c, { 수학: "김선생", 영어: "  " });
    expect((await c.req("/api/me")).body.teachers).toEqual({ 수학: "김선생" });
  });

  it("너무 긴 이름과 너무 많은 과목은 거절한다", async () => {
    const { c } = await setup();
    expect((await save(c, { 수학: "가".repeat(21) })).status).toBe(400);
    expect((await save(c, Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`과목${i}`, "a"])))).status).toBe(400);
  });

  it("구글 로그인으로 계정이 합쳐지면 이름도 합쳐지고, 기존 계정 값이 우선한다", async () => {
    const { app, c } = await setup();
    const phone = client(app);
    await phone.req("/api/session", { method: "POST" });
    await save(phone, { 수학: "원래 선생님" });
    await phone.req("/api/auth/google", { method: "POST", json: { credential: "me" } });

    await save(c, { 수학: "새 선생님", 국어: "박선생" });
    const merged = (await c.req("/api/auth/google", { method: "POST", json: { credential: "me" } })).body;
    expect(merged.teachers).toEqual({ 수학: "원래 선생님", 국어: "박선생" });
  });
});

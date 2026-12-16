import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { markConflicts, parseDishes } from "../src/domain/allergy";
import { eventMessage, mealMessage } from "../src/push/messages";
import { kstNow, tick } from "../src/push/scheduler";
import type { Sender } from "../src/push/send";
import { client, testDeps } from "./helpers";

describe("kstNow", () => {
  it("UTC를 KST 날짜·시각으로 바꾼다", () => {
    expect(kstNow(new Date("2026-12-16T11:30:00Z"))).toEqual({ date: "2026-12-16", hhmm: "20:30" });
    expect(kstNow(new Date("2026-12-16T15:30:00Z"))).toEqual({ date: "2026-12-17", hhmm: "00:30" });
  });
});

describe("messages", () => {
  const dishes = (raw: string, mine: number[]) => markConflicts(parseDishes(raw), mine);

  it("알레르기가 없으면 모든 메뉴를 본문에", () => {
    const m = mealMessage(dishes("밥<br/>국 (5)", []))!;
    expect(m.title).toBe("오늘 급식");
    expect(m.body).toBe("밥, 국");
  });

  it("겹치는 메뉴는 목록에서 빼고 경고 줄을 붙인다", () => {
    const m = mealMessage(dishes("밥<br/>돈까스 (10)", [10]))!;
    expect(m.body.split("\n")).toEqual(["밥", "⚠ 알레르기: 돈까스"]);
  });

  it("메뉴가 없으면 null", () => {
    expect(mealMessage([])).toBeNull();
  });

  it("일정 메시지는 D-n, 당일은 D-DAY", () => {
    const e = { id: "1", date: "2026-12-18", kind: "수행평가" as const, subject: "수학", title: "서술형", memo: "", remindDaysBefore: 0 };
    expect(eventMessage(e, 0)).toEqual({ title: "수행평가 D-DAY", body: "수학 서술형" });
    expect(eventMessage(e, 2).title).toBe("수행평가 D-2");
  });
});

const school = { school_office: "Z10", school_code: "0000000", school_name: "예시", school_kind: "고등학교" };
const lunch = { MLSV_YMD: "20261216", MMEAL_SC_CODE: "2", DDISH_NM: "밥<br/>돈까스 (10)", CAL_INFO: "800 Kcal" };

async function world(neisRows: object[] = [lunch]) {
  const deps = await testDeps({ neis: async () => neisRows as any });
  const send = vi.fn<Sender>(async () => "ok");
  const addOwner = async (o: { meal_time?: string; remind_time?: string; allergies?: number[] }, subs = 1) => {
    const { rows } = await deps.db.query(
      `insert into owners(school_office, school_code, school_name, school_kind, meal_time, remind_time, allergies)
       values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [school.school_office, school.school_code, school.school_name, school.school_kind, o.meal_time ?? null, o.remind_time ?? "19:00", o.allergies ?? []],
    );
    for (let i = 0; i < subs; i++) {
      await deps.db.query("insert into push_subs(endpoint, owner_id, keys) values ($1,$2,'{}')", [`https://p/${rows[0].id}/${i}`, rows[0].id]);
    }
    return rows[0].id as string;
  };
  return { deps, send, addOwner, run: (now: string) => tick(new Date(now), { db: deps.db, neis: deps.neis, send }) };
}

describe("tick: 급식 알림", () => {
  it("meal_time이 지금(KST)일 때만 보낸다", async () => {
    const w = await world();
    await w.addOwner({ meal_time: "08:00", allergies: [10] });
    await w.run("2026-12-16T00:00:00Z"); // 09:00 KST
    expect(w.send).toHaveBeenCalledTimes(0);
    await w.run("2026-12-15T23:00:00Z"); // 12-16 08:00 KST
    expect(w.send).toHaveBeenCalledTimes(1);
    expect(w.send.mock.calls[0]![1]).toMatchObject({ title: "오늘 급식", body: "밥\n⚠ 알레르기: 돈까스" });
  });

  it("같은 분에 두 번 돌아도 한 번만 보낸다", async () => {
    const w = await world();
    await w.addOwner({ meal_time: "08:00" });
    await w.run("2026-12-15T23:00:00Z");
    await w.run("2026-12-15T23:00:30Z");
    expect(w.send).toHaveBeenCalledTimes(1);
  });

  it("급식이 없는 날은 보내지 않고 에러도 없다", async () => {
    const w = await world([]);
    await w.addOwner({ meal_time: "08:00" });
    await expect(w.run("2026-12-15T23:00:00Z")).resolves.toBeUndefined();
    expect(w.send).not.toHaveBeenCalled();
  });

  it("구독이 없는 owner는 건너뛴다", async () => {
    const w = await world();
    await w.addOwner({ meal_time: "08:00" }, 0);
    await w.run("2026-12-15T23:00:00Z");
    expect(w.send).not.toHaveBeenCalled();
  });
});

describe("tick: 일정 알림", () => {
  it("일정 날짜 - remindDaysBefore가 오늘이고 remind_time일 때만", async () => {
    const w = await world([]);
    const id = await w.addOwner({ remind_time: "19:00" });
    await w.deps.db.query("insert into events(owner_id,date,kind,subject,title,remind_days_before) values ($1,'2026-12-18','수행평가','수학','서술형',2)", [id]);
    await w.run("2026-12-17T10:00:00Z"); // 12-17 19:00 KST
    expect(w.send).not.toHaveBeenCalled();
    await w.run("2026-12-16T10:00:00Z"); // 12-16 19:00 KST
    expect(w.send).toHaveBeenCalledTimes(1);
    expect(w.send.mock.calls[0]![1]).toMatchObject({ title: "수행평가 D-2", body: "수학 서술형" });
  });

  it("알림이 꺼진 일정(null)은 보내지 않는다", async () => {
    const w = await world([]);
    const id = await w.addOwner({ remind_time: "19:00" });
    await w.deps.db.query("insert into events(owner_id,date,kind,title) values ($1,'2026-12-16','시험','중간')", [id]);
    await w.run("2026-12-16T10:00:00Z");
    expect(w.send).not.toHaveBeenCalled();
  });
});

describe("tick: 구독 정리", () => {
  it("gone이면 구독을 지우고 다른 owner 발송은 계속한다", async () => {
    const w = await world();
    const a = await w.addOwner({ meal_time: "08:00" });
    await w.addOwner({ meal_time: "08:00" });
    w.send.mockImplementation(async (sub) => (sub.endpoint.includes(a) ? "gone" : "ok"));
    await w.run("2026-12-15T23:00:00Z");
    expect(w.send).toHaveBeenCalledTimes(2);
    expect((await w.deps.db.query("select count(*)::int n from push_subs")).rows[0].n).toBe(1);
  });

  it("한 owner의 발송이 throw해도 다른 owner는 보낸다", async () => {
    const w = await world();
    const a = await w.addOwner({ meal_time: "08:00" });
    await w.addOwner({ meal_time: "08:00" });
    w.send.mockImplementation(async (sub) => {
      if (sub.endpoint.includes(a)) throw new Error("boom");
      return "ok";
    });
    await w.run("2026-12-15T23:00:00Z");
    expect(w.send).toHaveBeenCalledTimes(2);
  });
});

describe("push routes", () => {
  it("공개키 조회, 구독 등록(upsert)과 삭제", async () => {
    const app = buildApp(await testDeps());
    const c = client(app);
    await c.req("/api/session", { method: "POST" });
    expect((await c.req("/api/push/key")).body).toEqual({ publicKey: "test-public-key" });
    const sub = { endpoint: "https://push.example/abc", keys: { p256dh: "k", auth: "a" } };
    expect((await c.req("/api/push", { method: "PUT", json: sub })).status).toBe(200);
    expect((await c.req("/api/push", { method: "PUT", json: sub })).status).toBe(200);
    expect((await c.req("/api/push", { method: "DELETE", json: { endpoint: sub.endpoint } })).status).toBe(200);
    expect((await c.req("/api/push", { method: "PUT", json: { endpoint: "x" } })).status).toBe(400);
  });
});

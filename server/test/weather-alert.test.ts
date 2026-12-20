import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import type { Sender } from "../src/push/send";
import { weatherAlerts } from "../src/push/scheduler";
import type { Weather, WeatherApi } from "../src/weather/open-meteo";
import { client, signup, testDeps } from "./helpers";

const dry: Weather = { tempC: 14, minC: 9, maxC: 18, code: 3, rainChance: 10, rainMm: 0, raining: false, rainHours: [] };

async function world(forecast: Partial<Weather> = {}, pm10: number | null = null) {
  const weather: WeatherApi = {
    geocode: vi.fn(async () => ({ lat: 37.53, lon: 126.97, name: "예시구" })),
    forecast: vi.fn(async () => ({ ...dry, ...forecast })),
    air: vi.fn(async () => pm10),
  };
  const neis = vi.fn(async (endpoint: string) =>
    endpoint === "schoolInfo" ? [{ ORG_RDNMA: "가상특별시 예시구 견본로 1" }] : [],
  );
  const deps = await testDeps({ neis: neis as any, weather });
  const send = vi.fn<Sender>(async () => "ok");
  const addOwner = async (o: { weather_alert?: boolean } = {}, subs = 1) => {
    const { rows } = await deps.db.query(
      `insert into owners(school_office, school_code, school_name, school_kind, weather_alert)
       values ('Z10','0000000','예시','고등학교',$1) returning id`,
      [o.weather_alert ?? true],
    );
    for (let i = 0; i < subs; i++) {
      await deps.db.query("insert into push_subs(endpoint, owner_id, keys) values ($1,$2,'{}')", [`https://p/${rows[0].id}/${i}`, rows[0].id]);
    }
    return rows[0].id as string;
  };
  return { deps, send, addOwner, run: (now: string) => weatherAlerts(new Date(now), { db: deps.db, neis: neis as any, send, weather }) };
}

// 2026-12-16 KST 13:10 = 04:10Z
const AT_1310 = "2026-12-16T04:10:00Z";

describe("날씨 변화 알림", () => {
  it("1시간 안에 비가 시작하면 한 번만 알린다", async () => {
    const w = await world({ rainHours: [14] });
    await w.addOwner();
    await w.run(AT_1310);
    expect(w.send).toHaveBeenCalledTimes(1);
    expect(w.send.mock.calls[0]![1]).toEqual({
      title: "곧 비가 와요",
      body: "오후 2시에 비가 올 것 같아요. 우산 챙기세요.",
      url: "/",
    });
    await w.run("2026-12-16T04:50:00Z");
    expect(w.send).toHaveBeenCalledTimes(1);
  });

  it("이미 비가 오거나 먼 시간이면 보내지 않는다", async () => {
    for (const f of [{ raining: true, rainHours: [14] }, { rainHours: [17] }, { rainHours: [9] }]) {
      const w = await world(f);
      await w.addOwner();
      await w.run(AT_1310);
      expect(w.send, JSON.stringify(f)).not.toHaveBeenCalled();
    }
  });

  it("미세먼지가 나쁘면 하루 한 번 알린다", async () => {
    const w = await world({}, 95);
    await w.addOwner();
    await w.run(AT_1310);
    expect(w.send).toHaveBeenCalledTimes(1);
    expect(w.send.mock.calls[0]![1]).toMatchObject({ title: "미세먼지가 나빠요", body: "PM10 95㎍/㎥ · 마스크 챙기세요" });
    await w.run("2026-12-16T04:40:00Z");
    expect(w.send).toHaveBeenCalledTimes(1);
    await w.run("2026-12-17T00:00:00Z"); // 다음 날 09:00 KST
    expect(w.send).toHaveBeenCalledTimes(2);
  });

  it("괜찮은 날과 알림을 끈 사람, 구독이 없는 사람은 보내지 않는다", async () => {
    const w = await world({}, 40);
    await w.addOwner({ weather_alert: false });
    await w.addOwner({}, 0);
    await w.run(AT_1310);
    expect(w.send).not.toHaveBeenCalled();

    const bad = await world({}, 95);
    await bad.addOwner({ weather_alert: false });
    await bad.run(AT_1310);
    expect(bad.send).not.toHaveBeenCalled();
  });

  it("위치를 못 찾거나 예보가 실패해도 다른 사람은 계속 보낸다", async () => {
    const none = await world({ rainHours: [14] });
    await none.addOwner();
    (none.deps.weather!.geocode as any).mockImplementationOnce(async () => null);
    await expect(none.run(AT_1310)).resolves.toBeUndefined();
    expect(none.send).not.toHaveBeenCalled();

    const w = await world({ rainHours: [14] });
    await w.addOwner();
    await w.addOwner();
    (w.deps.weather!.forecast as any).mockRejectedValueOnce(new Error("down"));
    await expect(w.run(AT_1310)).resolves.toBeUndefined();
    expect(w.send).toHaveBeenCalledTimes(1);
    expect(w.send.mock.calls[0]![0].endpoint).toMatch(/^https:\/\/p\//);
  });

  it("설정에서 끄고 켤 수 있고 기본은 켜짐", async () => {
    const c = client(buildApp(await testDeps()));
    await signup(c);
    expect((await c.req("/api/me")).body.weatherAlert).toBe(true);
    expect((await c.req("/api/me", { method: "PATCH", json: { weatherAlert: false } })).body.weatherAlert).toBe(false);
  });
});

import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { makeWeather, parseAir, parseForecast, type WeatherApi } from "../src/weather/open-meteo";
import { client, signup, testDeps } from "./helpers";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("parseForecast", () => {
  const hours = Array.from({ length: 24 }, (_, h) => h);
  const sample = {
    current: { temperature_2m: 14.2, precipitation: 0, weather_code: 3 },
    daily: { temperature_2m_max: [18.4], temperature_2m_min: [9.1], precipitation_probability_max: [80], precipitation_sum: [3.2] },
    hourly: {
      precipitation_probability: hours.map((h) => ([14, 15, 16].includes(h) ? 70 : 0)),
      precipitation: hours.map((h) => (h === 15 ? 1.2 : h === 9 ? 0.1 : 0)),
    },
  };

  it("기온·강수 요약과 비 올 시간대를 뽑는다", () => {
    expect(parseForecast(sample)).toEqual({
      tempC: 14, minC: 9, maxC: 18, code: 3, rainChance: 80, rainMm: 3.2, raining: false, rainHours: [14, 15, 16],
    });
  });

  it("지금 강수량이 있으면 raining", () => {
    expect(parseForecast({ ...sample, current: { ...sample.current, precipitation: 0.5 } }).raining).toBe(true);
  });

  it("응답 형식이 다르면 에러", () => {
    expect(() => parseForecast({})).toThrow();
  });
});

describe("parseAir", () => {
  it("PM10 값을 반올림하고 없으면 null", () => {
    expect(parseAir({ current: { pm10: 92.6 } })).toBe(93);
    expect(parseAir({ current: {} })).toBeNull();
  });
});

describe("makeWeather.geocode", () => {
  const kr = (admin1: string, lat: number) => ({ name: "예시구", latitude: lat, longitude: 127, country_code: "KR", admin1 });
  const api = (results: Record<string, unknown[]>) =>
    makeWeather(vi.fn(async (u: URL | string) => json({ results: results[new URL(u).searchParams.get("name")!] })) as unknown as typeof fetch);

  it("구 이름으로 찾고 시·도가 맞는 결과를 고른다", async () => {
    const w = api({ 예시구: [kr("부산광역시", 35), kr("가상특별시", 37.5)] });
    expect(await w.geocode("가상특별시 예시구 견본로 1")).toEqual({ lat: 37.5, lon: 127, name: "예시구" });
  });

  it("구 검색 결과가 없으면 시·도로 다시 찾는다", async () => {
    const w = api({ 예시구: [], 가상특별시: [{ ...kr("가상특별시", 37.56), name: "가상" }] });
    expect(await w.geocode("가상특별시 예시구 견본로 1")).toEqual({ lat: 37.56, lon: 127, name: "가상" });
  });

  it("한국 밖 결과는 무시하고, 아무것도 없으면 null", async () => {
    const w = api({ 예시구: [{ ...kr("가상특별시", 1), country_code: "JP" }], 가상특별시: [] });
    expect(await w.geocode("가상특별시 예시구 견본로 1")).toBeNull();
    expect(await w.geocode("")).toBeNull();
  });
});

const school = { office: "Z10", code: "0000000", name: "예시고등학교", kind: "고등학교" };
const wx = { tempC: 14, minC: 9, maxC: 18, code: 3, rainChance: 80, rainMm: 3.2, raining: false, rainHours: [14, 15] };

async function setup(weather?: Partial<WeatherApi>, me: object = { school, grade: 2, classNm: "3" }) {
  const api: WeatherApi = {
    geocode: vi.fn(async () => ({ lat: 37.53, lon: 126.97, name: "예시구" })),
    forecast: vi.fn(async () => wx),
    ...weather,
  };
  const deps = await testDeps({
    weather: api,
    neis: async () => [{ ORG_RDNMA: "가상특별시 예시구 견본로 1" }],
  });
  const c = client(buildApp(deps));
  await signup(c);
  await c.req("/api/me", { method: "PATCH", json: me });
  return { c, api };
}

describe("GET /api/weather", () => {
  it("학교 주소로 위치를 찾아 오늘 예보를 돌려준다", async () => {
    const { c, api } = await setup();
    const res = await c.req("/api/weather");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...wx, place: "예시구" });
    expect(api.geocode).toHaveBeenCalledWith("가상특별시 예시구 견본로 1");
  });

  it("두 번째 요청은 캐시를 쓴다", async () => {
    const { c, api } = await setup();
    await c.req("/api/weather");
    await c.req("/api/weather");
    expect(api.geocode).toHaveBeenCalledTimes(1);
    expect(api.forecast).toHaveBeenCalledTimes(1);
  });

  it("학교가 없으면 409, 위치를 못 찾으면 404", async () => {
    expect((await (await setup(undefined, {})).c.req("/api/weather")).status).toBe(409);
    const { c } = await setup({ geocode: async () => null });
    expect((await c.req("/api/weather")).status).toBe(404);
  });
});

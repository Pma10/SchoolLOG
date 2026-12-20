import { NeisError } from "../neis/client";

/** 날씨 조회 실패. 외부 서비스 장애라 NEIS 장애와 같이 502로 처리된다. */
export class WeatherError extends NeisError {}

export type Weather = {
  tempC: number;
  minC: number;
  maxC: number;
  code: number; // WMO 날씨 코드(현재)
  rainChance: number; // 오늘 최대 강수확률 %
  rainMm: number; // 오늘 강수량 합
  raining: boolean; // 지금 비가 오는 중
  rainHours: number[]; // 오늘 비가 올 것 같은 시각(0~23)
};

export type Place = { lat: number; lon: number; name: string };
export type WeatherApi = {
  geocode: (address: string) => Promise<Place | null>;
  forecast: (lat: number, lon: number) => Promise<Weather>;
  air?: (lat: number, lon: number) => Promise<number | null>; // 미세먼지 PM10
};

type Json = Record<string, any>;
const num = (v: unknown): number => {
  if (typeof v !== "number" || Number.isNaN(v)) throw new WeatherError("Open-Meteo unexpected response");
  return v;
};

export function parseForecast(j: Json): Weather {
  const cur = j.current ?? {};
  const day = j.daily ?? {};
  const hr = j.hourly ?? {};
  const prob: number[] = hr.precipitation_probability ?? [];
  const mm: number[] = hr.precipitation ?? [];
  const rainHours = prob.map((p, h) => ((p ?? 0) >= 50 || (mm[h] ?? 0) >= 0.3 ? h : -1)).filter((h) => h >= 0);
  return {
    tempC: Math.round(num(cur.temperature_2m)),
    minC: Math.round(num(day.temperature_2m_min?.[0])),
    maxC: Math.round(num(day.temperature_2m_max?.[0])),
    code: num(cur.weather_code),
    rainChance: Math.round(day.precipitation_probability_max?.[0] ?? 0),
    rainMm: Math.round((day.precipitation_sum?.[0] ?? 0) * 10) / 10,
    raining: (cur.precipitation ?? 0) > 0,
    rainHours,
  };
}

/** 대기질 응답에서 PM10(㎍/㎥)만 꺼낸다. 값이 없으면 null. */
export function parseAir(j: Json): number | null {
  const v = j.current?.pm10;
  return typeof v === "number" && !Number.isNaN(v) ? Math.round(v) : null;
}

/** Open-Meteo(키 없음, 비상업 무료). 주소의 시/군/구로 위치를 찾고, 그 위치의 오늘 예보를 가져온다. */
export function makeWeather(fetchImpl: typeof fetch = fetch): WeatherApi {
  const get = async (url: string): Promise<Json> => {
    try {
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new WeatherError(`Open-Meteo HTTP ${res.status}`);
      return (await res.json()) as Json;
    } catch (e) {
      throw e instanceof WeatherError ? e : new WeatherError(`Open-Meteo request failed: ${String(e)}`);
    }
  };

  return {
    async geocode(address) {
      const [region, district] = address.trim().split(/\s+/);
      if (!region) return null;
      for (const q of [district, region].filter((x): x is string => !!x)) {
        const data = await get(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&language=ko&format=json`,
        );
        const kr: Json[] = (data.results ?? []).filter((r: Json) => r.country_code === "KR");
        // 같은 이름의 구가 여러 시에 있다(중구 등): 시·도 앞 2글자가 맞는 것을 고른다
        const hit = kr.find((r) => String(r.admin1 ?? "").slice(0, 2) === region.slice(0, 2)) ?? (q === region ? kr[0] : undefined);
        if (hit) return { lat: hit.latitude, lon: hit.longitude, name: hit.name };
      }
      return null;
    },

    async forecast(lat, lon) {
      return parseForecast(
        await get(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=Asia%2FSeoul&forecast_days=1` +
            `&current=temperature_2m,precipitation,weather_code` +
            `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum` +
            `&hourly=precipitation_probability,precipitation`,
        ),
      );
    },

    async air(lat, lon) {
      return parseAir(
        await get(
          `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&timezone=Asia%2FSeoul&current=pm10`,
        ),
      );
    },
  };
}

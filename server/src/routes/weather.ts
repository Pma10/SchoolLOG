import { Hono } from "hono";
import type { AppDeps } from "../app";
import { TTL, cached } from "../neis/cache";
import { requireOwner, type Env } from "../owner";

export function weatherRoutes(deps: AppDeps) {
  const { db, neis, weather } = deps;
  const r = new Hono<Env>();
  r.use("/weather", requireOwner(deps));

  r.get("/weather", async (c) => {
    const { school } = c.get("owner");
    if (!school) return c.json({ error: "학교를 먼저 선택해주세요" }, 409);

    const info = await cached(db, `school:${school.office}:${school.code}`, TTL.school, () =>
      neis("schoolInfo", { ATPT_OFCDC_SC_CODE: school.office, SD_SCHUL_CODE: school.code }),
    );
    const address = info[0]?.ORG_RDNMA ?? "";
    const place = await cached(db, `geo:${address}`, TTL.geo, () => weather.geocode(address));
    if (!place) return c.json({ error: "학교 위치를 찾지 못했어요" }, 404);

    // 좌표를 소수 둘째 자리(약 1km)로 묶어 같은 동네 학교끼리 예보를 공유한다
    const w = await cached(db, `wx:${place.lat.toFixed(2)}:${place.lon.toFixed(2)}`, TTL.weather, () =>
      weather.forecast(place.lat, place.lon),
    );
    return c.json({ ...w, place: place.name });
  });

  return r;
}

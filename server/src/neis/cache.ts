import type { Pool } from "../db";

export const TTL = { school: 7 * 24 * 3600e3, meal: 12 * 3600e3, timetable: 3600e3, geo: 90 * 24 * 3600e3, weather: 30 * 60e3 };

/** 오래된 캐시 행을 지운다. 기간·검색어가 제각각인 키가 쌓이는 걸 막는다. */
export async function purgeCache(db: Pool, days = 30): Promise<void> {
  await db.query("delete from neis_cache where fetched_at < now() - make_interval(days => $1)", [days]);
}

/** 신선한 캐시면 그대로, 아니면 load. load가 실패하면 만료된 캐시라도 돌려준다. */
export async function cached<T>(db: Pool, key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const { rows } = await db.query(
    "select payload, extract(epoch from now() - fetched_at) * 1000 as age from neis_cache where key = $1",
    [key],
  );
  const hit = rows[0];
  if (hit && Number(hit.age) < ttlMs) return hit.payload as T;
  try {
    const value = await load();
    await db.query(
      `insert into neis_cache(key, payload, fetched_at) values ($1, $2, now())
       on conflict (key) do update set payload = excluded.payload, fetched_at = excluded.fetched_at`,
      [key, JSON.stringify(value)],
    );
    return value;
  } catch (e) {
    if (hit) return hit.payload as T;
    throw e;
  }
}

import { ApiError } from "../api";
import type { Me } from "../types";

type Store = Pick<Storage, "getItem" | "setItem">;
type Box = { me?: unknown; items: Record<string, unknown> };
const KEY = "sl:cache";

/** 화면 데이터를 기기에 저장해 두는 작은 캐시. 저장소가 없거나 가득 차도 캐시 없이 동작한다. */
export function makeCache(store: Store, max = 40) {
  const load = (): Box => {
    try {
      const b = JSON.parse(store.getItem(KEY) ?? "null");
      if (b?.items) return b;
    } catch {
      /* 저장소 차단·손상 */
    }
    return { items: {} };
  };
  const save = (b: Box) => {
    try {
      store.setItem(KEY, JSON.stringify(b));
    } catch {
      /* 저장 공간 부족·차단 */
    }
  };

  return {
    get: <T>(path: string) => load().items[path] as T | undefined,
    set(path: string, value: unknown) {
      const b = load();
      delete b.items[path]; // 다시 넣어 최신 순서로
      b.items[path] = value;
      for (const k of Object.keys(b.items).slice(0, -max)) delete b.items[k];
      save(b);
    },
    remove(path: string) {
      const b = load();
      delete b.items[path];
      save(b);
    },
    getMe: () => load().me as Me | undefined,
    clear: () => save({ items: {} }),
    /** 학교·학년·알레르기·계정이 바뀌면 그 기준으로 받은 데이터는 더 이상 맞지 않으므로 비운다. */
    setMe(me: unknown) {
      if (JSON.stringify(load().me) !== JSON.stringify(me)) save({ me, items: {} });
    },
  };
}

export type Cache = ReturnType<typeof makeCache>;

export const cache = makeCache({
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => localStorage.setItem(k, v),
});

/** 저장해 둔 적 없는 화면을 미리 받아 둔다. 실패하면 그 화면을 열 때 다시 받는다. */
export async function prefetch(c: Cache, path: string, fetcher: () => Promise<unknown>) {
  if (c.get(path) !== undefined) return;
  try {
    c.set(path, await fetcher());
  } catch {
    /* 조용히 넘어간다 */
  }
}

/** 새로 받아 저장한다. 네트워크·서버 오류면 저장해 둔 값을 쓰고, 4xx면 저장값을 버린다. */
export async function revalidate<T>(c: Cache, path: string, fetcher: () => Promise<unknown>): Promise<{ data: T | null; error: string }> {
  try {
    const data = (await fetcher()) as T;
    c.set(path, data);
    return { data, error: "" };
  } catch (e) {
    const error = e instanceof ApiError ? e.message : "연결할 수 없어요. 인터넷을 확인해 주세요.";
    if (e instanceof ApiError && e.status < 500) {
      c.remove(path);
      return { data: null, error };
    }
    const saved = c.get<T>(path);
    return saved === undefined ? { data: null, error } : { data: saved, error: "" };
  }
}

import { ApiError } from "../api";
import type { Kind } from "../types";

export type OutboxEvent = {
  key: string;
  ownerId: string;
  date: string;
  kind: Kind;
  subject: string;
  title: string;
  memo: string;
  remindDaysBefore: number | null;
};

type Store = Pick<Storage, "getItem" | "setItem">;
const KEY = "sl:outbox";

/** 오프라인에서 추가한 일정. 계정별로 저장해 두고 온라인이 되면 서버로 보낸다. */
export function makeOutbox(store: Store) {
  const readAll = (): OutboxEvent[] => {
    try {
      const all = JSON.parse(store.getItem(KEY) ?? "[]");
      return Array.isArray(all) ? all : [];
    } catch {
      return [];
    }
  };
  const writeAll = (all: OutboxEvent[]) => {
    try {
      store.setItem(KEY, JSON.stringify(all));
    } catch {
      /* 저장 공간 부족·차단 */
    }
  };
  return {
    load: (ownerId: string) => readAll().filter((e) => e.ownerId === ownerId),
    add(ownerId: string, event: Omit<OutboxEvent, "key" | "ownerId">): OutboxEvent {
      const item: OutboxEvent = { ...event, key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ownerId };
      writeAll([...readAll(), item]);
      return item;
    },
    remove(ownerId: string, key: string) {
      writeAll(readAll().filter((e) => !(e.ownerId === ownerId && e.key === key)));
    },
    async flush(ownerId: string, post: (e: OutboxEvent) => Promise<unknown>): Promise<{ sent: number; left: number }> {
      let sent = 0;
      for (const e of readAll().filter((x) => x.ownerId === ownerId)) {
        try {
          await post(e);
          sent++;
        } catch (err) {
          // 네트워크·서버 오류나 로그인 만료는 나중에 다시, 나머지 4xx는 버린다
          if (!(err instanceof ApiError) || err.status >= 500 || err.status === 401 || err.status === 429) {
            return { sent, left: readAll().filter((x) => x.ownerId === ownerId).length };
          }
        }
        writeAll(readAll().filter((x) => !(x.ownerId === ownerId && x.key === e.key)));
      }
      return { sent, left: readAll().filter((x) => x.ownerId === ownerId).length };
    },
  };
}

export const outbox = makeOutbox({
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => localStorage.setItem(k, v),
});

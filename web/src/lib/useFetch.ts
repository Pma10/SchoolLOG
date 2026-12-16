import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { cache, revalidate } from "./cache";

/** GET 조회. path가 null이면 쉰다. 저장해 둔 값을 먼저 보여주고 뒤에서 새로 받는다. */
export function useFetch<T>(path: string | null) {
  const fromCache = () => {
    const data: T | null = (path ? cache.get<T>(path) : undefined) ?? null;
    return { path, data, error: "", loading: !!path && data === null };
  };
  const [state, setState] = useState(fromCache);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!path) return;
    let live = true;
    revalidate<T>(cache, path, () => api(path)).then((r) => live && setState({ path, ...r, loading: false }));
    window.addEventListener("online", reload);
    return () => {
      live = false;
      window.removeEventListener("online", reload);
    };
  }, [path, tick, reload]);

  // 경로가 막 바뀐 렌더에서는 이전 경로의 데이터를 보여주지 않는다
  const { data, error, loading } = state.path === path ? state : fromCache();
  return { data, error, loading, reload };
}

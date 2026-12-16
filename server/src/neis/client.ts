import type { NeisFetcher, NeisRow } from "./types";

export class NeisError extends Error {}

const BASE = "https://open.neis.go.kr/hub/";

export function makeNeisFetcher(key: string, fetchImpl: typeof fetch = fetch): NeisFetcher {
  return async (endpoint, params) => {
    const url = new URL(endpoint, BASE);
    for (const [k, v] of Object.entries({ KEY: key, Type: "json", pIndex: "1", pSize: "1000", ...params })) {
      url.searchParams.set(k, v);
    }
    let body: Record<string, unknown>;
    try {
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new NeisError(`NEIS HTTP ${res.status}`);
      body = (await res.json()) as Record<string, unknown>;
    } catch (e) {
      throw e instanceof NeisError ? e : new NeisError(`NEIS request failed: ${String(e)}`);
    }
    const result = body.RESULT as { CODE?: string; MESSAGE?: string } | undefined;
    if (result) {
      if (result.CODE === "INFO-200") return [];
      throw new NeisError(`NEIS ${result.CODE}: ${result.MESSAGE}`);
    }
    const block = body[endpoint] as { row?: NeisRow[] }[] | undefined;
    const rows = block?.[1]?.row;
    if (!rows) throw new NeisError("NEIS unexpected response");
    return rows;
  };
}

export function timetableEndpoint(kind: string) {
  switch (kind) {
    case "초등학교": return "elsTimetable";
    case "중학교": return "misTimetable";
    case "특수학교": return "spsTimetable";
    default: return "hisTimetable";
  }
}

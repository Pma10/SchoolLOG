export type NeisRow = Record<string, string>;

/** 나이스 엔드포인트를 호출해 row 배열을 돌려준다. 데이터가 없으면 []. */
export type NeisFetcher = (endpoint: string, params: Record<string, string>) => Promise<NeisRow[]>;

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Init = Omit<RequestInit, "body"> & { json?: unknown };

export async function api<T = unknown>(path: string, { json, headers, ...init }: Init = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    ...init,
    headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...headers },
    body: json !== undefined ? JSON.stringify(json) : undefined,
  });
  if (!res.ok) {
    let message = "요청에 실패했어요";
    try {
      message = (await res.json()).error ?? message;
    } catch {
      /* 본문이 JSON이 아님 */
    }
    if (res.status === 401) globalThis.dispatchEvent?.(new Event("sl:unauthorized")); // App이 로그인 화면으로 바꾼다
    throw new ApiError(res.status, message);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

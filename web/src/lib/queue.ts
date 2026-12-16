/** 비동기 작업을 호출 순서대로 하나씩 실행한다. 앞 작업이 실패해도 다음은 실행된다. */
export function makeQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const p = tail.then(fn);
    tail = p.catch(() => {});
    return p;
  };
}

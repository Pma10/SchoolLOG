/** 사이트 안 알림. 브라우저의 alert/confirm 대신 쓴다. */
export type Toast = { message: string; confirm?: string; danger?: boolean; resolve?: (ok: boolean) => void };

const AFTER_RELOAD = "sl:toast";
let current: Toast | null = null;
let listener = () => {};

export const getToast = () => current;

export function subscribe(fn: () => void) {
  listener = fn;
  return () => {
    listener = () => {};
  };
}

function show(next: Toast | null) {
  current?.resolve?.(false); // 답을 기다리던 확인이 밀려나면 취소로 본다
  current = next;
  listener();
}

export const toast = (message: string) => show({ message });

/** confirm() 대용. confirm은 진행 버튼에 쓸 글자. */
export const ask = (message: string, confirm: string, danger = false) =>
  new Promise<boolean>((resolve) => show({ message, confirm, danger, resolve }));

export function answer(ok: boolean) {
  current?.resolve?.(ok);
  show(null);
}

/** 화면을 새로 여는 작업(탈퇴 등) 뒤에 보여줄 알림 */
export const toastAfterReload = (message: string) => sessionStorage.setItem(AFTER_RELOAD, message);

export function flushToast() {
  const message = sessionStorage.getItem(AFTER_RELOAD);
  if (!message) return;
  sessionStorage.removeItem(AFTER_RELOAD);
  toast(message);
}

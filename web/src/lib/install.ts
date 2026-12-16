import { ask, getToast } from "./toast";

const KEY = "sl:install";
const AGAIN_AFTER = 7 * 86400e3;

type InstallEvent = Event & { prompt(): Promise<unknown> };
let deferred: InstallEvent | null = null; // 안드로이드 Chrome이 건네주는 설치 창
let onReady = () => {};

const isIos = (ua: string, touchPoints: number) => /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && touchPoints > 1);

/** 아이폰·아이패드의 브라우저. 설치 창을 띄울 방법이 없어 안내만 한다. 앱 속 브라우저에는 "홈 화면에 추가"가 없다. */
export function isIosBrowser(ua: string, touchPoints: number): boolean {
  return isIos(ua, touchPoints) && /safari\//i.test(ua) && !/kakaotalk|naver|instagram|fban|fbav|line\//i.test(ua);
}

/** 설치 창을 띄울 수 없을 때 직접 설치하는 방법. */
export function installGuide(ua: string, touchPoints: number): string {
  if (isIosBrowser(ua, touchPoints)) return "공유 버튼을 누른 뒤 ‘홈 화면에 추가’를 선택하세요.";
  if (isIos(ua, touchPoints)) return "이 화면에서는 설치할 수 없어요. 주소를 Safari에서 연 뒤 공유 버튼 → ‘홈 화면에 추가’를 선택하세요.";
  if (/android/i.test(ua)) return "브라우저 메뉴(⋮)에서 ‘홈 화면에 추가’ 또는 ‘앱 설치’를 선택하세요.";
  return "주소창의 설치 아이콘이나 브라우저 메뉴에서 ‘설치’를 선택하세요.";
}

export const recentlyAsked = (saved: string | null, now: number) => now - Number(saved ?? 0) < AGAIN_AFTER;

export const installed = () =>
  matchMedia("(display-mode: standalone)").matches || !!(navigator as unknown as { standalone?: boolean }).standalone;

/** 설치 창 이벤트는 화면이 뜨기 전에 올 수 있어 시작할 때 잡아 둔다. PC는 브라우저 기본 동작에 맡긴다. */
export function captureInstallPrompt() {
  addEventListener("beforeinstallprompt", (e) => {
    if (!matchMedia("(pointer: coarse)").matches) return;
    e.preventDefault();
    deferred = e as InstallEvent;
    onReady();
  });
}

/** 브라우저의 설치 창을 띄운다. 띄울 수 없으면 false. */
export async function promptInstall(): Promise<boolean> {
  const event = deferred;
  if (!event) return false;
  deferred = null; // 한 번만 쓸 수 있다
  await event.prompt();
  return true;
}

/** 휴대폰이면 잠시 뒤 "홈 화면에 설치할까요?"를 묻는다. 돌려주는 함수는 취소용. */
export function offerInstall() {
  const show = async () => {
    const ios = isIosBrowser(navigator.userAgent, navigator.maxTouchPoints);
    if ((!deferred && !ios) || installed() || getToast() || recentlyAsked(localStorage.getItem(KEY), Date.now())) return;
    localStorage.setItem(KEY, String(Date.now())); // 답과 상관없이 한동안 다시 묻지 않는다
    if (deferred) {
      // 취소하면 설치 창을 남겨 두어 설정에서 다시 쓸 수 있게 한다
      if (await ask("홈 화면에 설치할까요? 앱처럼 바로 열 수 있어요.", "설치")) await promptInstall();
    } else {
      await ask("홈 화면에 설치할까요? 공유 버튼을 누른 뒤 ‘홈 화면에 추가’를 선택하면 앱처럼 쓰고 알림도 받을 수 있어요.", "알겠어요");
    }
  };
  const timer = setTimeout(show, 1500);
  onReady = () => void show(); // 설치 창 이벤트가 늦게 오는 경우
  return () => {
    clearTimeout(timer);
    onReady = () => {};
  };
}

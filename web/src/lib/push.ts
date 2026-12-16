import { api } from "../api";

export type PushState = "unsupported" | "denied" | "off" | "on";

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const toKey = (b64: string) => {
  const raw = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export async function pushState(): Promise<PushState> {
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/sw.js");
  return (await reg?.pushManager.getSubscription()) && Notification.permission === "granted" ? "on" : "off";
}

export async function enablePush(): Promise<"ok" | "denied" | "unsupported"> {
  if (!supported()) return "unsupported";
  if ((await Notification.requestPermission()) !== "granted") return "denied";
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const { publicKey } = await api<{ publicKey: string }>("/api/push/key");
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) }));
  await api("/api/push", { method: "PUT", json: sub.toJSON() });
  return "ok";
}

export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration("/sw.js");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await api("/api/push", { method: "DELETE", json: { endpoint: sub.endpoint } });
  await sub.unsubscribe();
}

/** 서버 쪽 구독이 이미 지워진 뒤(탈퇴) 브라우저의 구독만 해제한다. */
export async function dropPush(): Promise<void> {
  const reg = await navigator.serviceWorker?.getRegistration("/sw.js");
  await (await reg?.pushManager?.getSubscription())?.unsubscribe();
}

/** iOS Safari 탭: 홈 화면에 설치해야 푸시가 온다. */
export const needsIosInstall = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) &&
  !(navigator as unknown as { standalone?: boolean }).standalone &&
  !matchMedia("(display-mode: standalone)").matches;

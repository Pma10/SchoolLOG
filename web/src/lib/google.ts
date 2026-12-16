/* eslint-disable @typescript-eslint/no-explicit-any */
export const GOOGLE_CLIENT_ID = import.meta.env.GOOGLE_CLIENT_ID as string | undefined;

let loading: Promise<void> | null = null;
const load = () =>
  (loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("구글 로그인을 불러오지 못했어요"));
    document.head.appendChild(s);
  }));

export async function renderGoogleButton(el: HTMLElement, onCredential: (credential: string) => void) {
  await load();
  const g = (window as any).google.accounts.id;
  g.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r: { credential: string }) => onCredential(r.credential) });
  const theme = document.documentElement.dataset.theme;
  const dark = theme ? theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  g.renderButton(el, {
    theme: dark ? "filled_black" : "outline",
    shape: "pill",
    size: "large",
    text: "signin_with",
    logo_alignment: "center",
    locale: "ko",
    width: Math.min(400, el.clientWidth || 320), // 구글이 허용하는 최대 400px
  });
}

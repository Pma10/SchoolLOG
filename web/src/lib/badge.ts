type BadgeNav = { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

/** 홈 화면 앱 아이콘에 숫자를 띄운다. 지원하지 않는 브라우저면 아무 일도 하지 않는다. */
export function setBadge(count: number, nav: BadgeNav = navigator as unknown as BadgeNav) {
  try {
    if (count > 0) nav.setAppBadge?.(count)?.catch(() => {});
    else nav.clearAppBadge?.()?.catch(() => {});
  } catch {
    /* 미지원 */
  }
}

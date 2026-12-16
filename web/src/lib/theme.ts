export type Theme = "system" | "light" | "dark";

export const getTheme = (): Theme => (localStorage.getItem("theme") as Theme | null) ?? "system";

/** system이면 data-theme을 지워 OS 설정(prefers-color-scheme)을 따른다. */
export function setTheme(t: Theme) {
  if (t === "system") {
    localStorage.removeItem("theme");
    delete document.documentElement.dataset.theme;
  } else {
    localStorage.setItem("theme", t);
    document.documentElement.dataset.theme = t;
  }
}

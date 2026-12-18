export interface Theme {
  key: string;
  label: string;
  en: string;
  value: string;
}

/**
 * 主题色板。只换一个高饱和主色，其余从它派生（见 tokens.css 的 color-mix）。
 * 色相取自动效技能里 Agent 八状态的那套，彼此在暗场上对比度都够。
 */
export const THEMES: Theme[] = [
  { key: "amber", label: "琥珀", en: "AMBER", value: "#ffb400" },
  { key: "cyan", label: "青", en: "CYAN", value: "#22d3ee" },
  { key: "mint", label: "薄荷", en: "MINT", value: "#34d399" },
  { key: "violet", label: "紫罗兰", en: "VIOLET", value: "#a78bfa" },
  { key: "magenta", label: "品红", en: "MAGENTA", value: "#e879f9" },
  { key: "azure", label: "钴蓝", en: "AZURE", value: "#3b82f6" },
];

export const ACCENT_KEY = "sv.accent";

export function applyAccent(value: string) {
  document.documentElement.style.setProperty("--accent", value);
}

export function currentAccent(): string {
  try {
    const saved = window.localStorage.getItem(ACCENT_KEY);
    if (saved && /^#[0-9a-f]{6}$/i.test(saved)) return saved;
  } catch {
    /* 忽略 */
  }
  return THEMES[0].value;
}

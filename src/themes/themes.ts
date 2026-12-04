import {
  ACCENT_PRESETS,
  THEME_TOKENS,
  contrastForegroundForHex,
  type ResolvedTheme,
  type ThemeId,
} from '../ui/tokens';

export { ACCENT_PRESETS, THEME_TOKENS, contrastForegroundForHex };
export type { ResolvedTheme, ThemeId };

export function resolveSystemTheme(): ResolvedTheme {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

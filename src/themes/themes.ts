import {
  ACCENT_PRESETS,
  THEME_TOKENS,
  contrastForegroundForHex,
  hexToRgbTuple,
  normalizeAdaptiveAccentHex,
  type ResolvedTheme,
  type ThemeId,
} from '../ui/tokens';

export {
  ACCENT_PRESETS,
  THEME_TOKENS,
  contrastForegroundForHex,
  hexToRgbTuple,
  normalizeAdaptiveAccentHex,
};
export type { ResolvedTheme, ThemeId };

export function resolveSystemTheme(): ResolvedTheme {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: light)')?.matches ? 'light' : 'dark';
  }
  return 'dark';
}

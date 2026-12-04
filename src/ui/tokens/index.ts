export type ResolvedTheme = 'dark' | 'light' | 'amoled';
export type ThemeId = ResolvedTheme | 'system';
export type AnimationSpeed = 'normal' | 'reduced' | 'off';

export interface ThemePalette {
  id: ResolvedTheme;
  label: string;
  bg: string;
  panel: string;
  raised: string;
  elevated: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentFg: string;
  hover: string;
}

export const THEME_TOKENS: Record<ResolvedTheme, ThemePalette> = {
  dark: {
    id: 'dark',
    label: 'Dark',
    bg: '#0F1115',
    panel: '#12151A',
    raised: '#1A1E25',
    elevated: '#14171C',
    border: '#20242C',
    text: '#E6E8EB',
    muted: '#9AA3B2',
    accent: '#7C9CFF',
    accentFg: '#0F1115',
    hover: '#1D2535',
  },
  light: {
    id: 'light',
    label: 'Light',
    bg: '#FAFAFB',
    panel: '#F2F3F5',
    raised: '#FFFFFF',
    elevated: '#FFFFFF',
    border: '#E3E5E9',
    text: '#1B1F27',
    muted: '#5B6472',
    accent: '#4F6FE8',
    accentFg: '#FFFFFF',
    hover: '#E4EAFD',
  },
  amoled: {
    id: 'amoled',
    label: 'AMOLED Black',
    bg: '#000000',
    panel: '#07090C',
    raised: '#0E1116',
    elevated: '#090B0F',
    border: '#191D24',
    text: '#F0F2F5',
    muted: '#8E97A6',
    accent: '#7C9CFF',
    accentFg: '#000000',
    hover: '#151D2B',
  },
};

export interface AccentPreset {
  id: string;
  label: string;
  value: string;
}

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  { id: 'cobalt', label: 'Cobalt', value: '#7C9CFF' },
  { id: 'sage', label: 'Sage', value: '#9AD69E' },
  { id: 'coral', label: 'Coral', value: '#F3A07A' },
  { id: 'lavender', label: 'Lavender', value: '#C4A7F5' },
] as const;

export const MOTION_TOKENS = {
  durationsMs: {
    instant: 80,
    fast: 120,
    base: 180,
    slow: 260,
    slower: 360,
  },
  durationsSec: {
    instant: 0.08,
    fast: 0.12,
    base: 0.18,
    slow: 0.26,
    slower: 0.36,
  },
  easings: {
    standard: [0.2, 0, 0, 1] as const,
    decelerate: [0, 0, 0.2, 1] as const,
    accelerate: [0.4, 0, 1, 1] as const,
  },
  spring: {
    type: 'spring' as const,
    stiffness: 480,
    damping: 36,
    mass: 0.9,
  },
  distances: {
    popoverY: 6,
    modalY: 8,
    toastX: 16,
  },
  scales: {
    press: 0.975,
    enter: 0.96,
  },
} as const;

export function getMotionScale(speed: AnimationSpeed, reduceAnimations: boolean): number {
  if (reduceAnimations || speed === 'off') return 0;
  if (speed === 'reduced') return 0.45;
  return 1;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** Computes highest-contrast WCAG foreground (#0F1115 or #FFFFFF) for any hex accent color. */
export function contrastForegroundForHex(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const lum = relativeLuminance(clean);
  const lumDark = 0.0056; // #0F1115
  const lumLight = 1.0; // #FFFFFF
  const ratioDark = (Math.max(lum, lumDark) + 0.05) / (Math.min(lum, lumDark) + 0.05);
  const ratioLight = (Math.max(lum, lumLight) + 0.05) / (Math.min(lum, lumLight) + 0.05);
  return ratioDark >= ratioLight ? '#0F1115' : '#FFFFFF';
}

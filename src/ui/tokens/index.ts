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
    bg: '#141415',
    panel: '#141415',
    raised: '#19191B',
    elevated: '#232325',
    border: '#27272A',
    text: '#EDEDED',
    muted: '#A1A1A6',
    accent: '#D97706',
    accentFg: '#FFFFFF',
    hover: '#232325',
  },
  light: {
    id: 'light',
    label: 'Light',
    bg: '#FAFAFA',
    panel: '#F4F4F5',
    raised: '#ECECEE',
    elevated: '#E4E4E7',
    border: '#E4E4E7',
    text: '#171717',
    muted: '#525252',
    accent: '#D97706',
    accentFg: '#FFFFFF',
    hover: '#ECECEE',
  },
  amoled: {
    id: 'amoled',
    label: 'AMOLED Black',
    bg: '#000000',
    panel: '#0A0A0B',
    raised: '#121214',
    elevated: '#1A1A1D',
    border: '#202024',
    text: '#F4F4F5',
    muted: '#A1A1A6',
    accent: '#D97706',
    accentFg: '#000000',
    hover: '#1A1A1D',
  },
};

export interface AccentPreset {
  id: string;
  label: string;
  value: string;
}

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  { id: 'ember', label: 'Ember', value: '#D97706' },
  { id: 'cobalt', label: 'Cobalt', value: '#7C9CFF' },
  { id: 'sage', label: 'Sage', value: '#9AD69E' },
  { id: 'lavender', label: 'Lavender', value: '#C4A7F5' },
] as const;

export const MOTION_TOKENS = {
  durationsMs: {
    instant: 80,
    fast: 140,
    base: 200,
    slow: 260,
    slower: 360,
  },
  durationsSec: {
    instant: 0.08,
    fast: 0.14,
    base: 0.2,
    slow: 0.26,
    slower: 0.36,
  },
  easings: {
    standard: [0.22, 1, 0.36, 1] as const,
    decelerate: [0.22, 1, 0.36, 1] as const,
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

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [124, 156, 255];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  let r: number;
  let g: number;
  let b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  const toHex = (v: number) =>
    Math.round(Math.min(255, Math.max(0, v * 255)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Adapts a Windows/wallpaper accent color to the active theme surface so its hue
 * tracks the desktop wallpaper while staying readable on dark, AMOLED, or light chrome.
 */
export function normalizeAdaptiveAccentHex(hex: string, theme: ResolvedTheme): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return THEME_TOKENS[theme].accent;
  }
  const [r, g, b] = hexToRgbTuple(clean);
  const [h, s, l] = rgbToHsl(r, g, b);
  const clampedL =
    theme === 'light'
      ? Math.min(0.5, Math.max(0.34, l))
      : Math.min(0.78, Math.max(0.58, l));
  const clampedS = s > 0.08 ? Math.min(0.88, Math.max(0.32, s)) : s;
  return hslToHex(h, clampedS, clampedL);
}

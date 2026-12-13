import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  THEME_TOKENS,
  contrastForegroundForHex,
  getMotionScale,
  hexToRgbTuple,
  type AnimationSpeed,
  type ResolvedTheme,
  type ThemeId,
} from '../ui/tokens';
import { MotionProvider } from '../ui/motion';
import { resolveSystemTheme } from './themes';

export interface VscodeColorThemeOverride {
  id: string;
  label: string;
  type: 'dark' | 'light';
  bg?: string;
  bgLowest?: string;
  panel?: string;
  border?: string;
  tx?: string;
  txSec?: string;
  accent?: string;
  synK?: string;
  synS?: string;
  synF?: string;
  synC?: string;
  synN?: string;
  synT?: string;
  selectionBg?: string;
  statusBg?: string;
  tabActiveBg?: string;
  lineNumFg?: string;
}

export interface ThemeContextValue {
  theme: ThemeId;
  resolvedTheme: ResolvedTheme;
  accent: string;
  animationSpeed: AnimationSpeed;
  reduceAnimations: boolean;
  extensionTheme: VscodeColorThemeOverride | null;
  setTheme: (theme: ThemeId) => void;
  setAccent: (accent: string) => void;
  setAnimationSpeed: (speed: AnimationSpeed) => void;
  setReduceAnimations: (reduce: boolean) => void;
  setExtensionTheme: (override: VscodeColorThemeOverride | null) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  children: React.ReactNode;
  defaultTheme?: ThemeId;
  defaultAccent?: string;
  defaultAnimationSpeed?: AnimationSpeed;
  defaultReduceAnimations?: boolean;
}

function getSystemReducedMotion(): boolean {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)')?.matches ?? false;
  }
  return false;
}

/** Manages runtime theme (dark/light/amoled/system), accent palette, and motion preferences. */
export function ThemeProvider({
  children,
  defaultTheme = 'dark',
  defaultAccent,
  defaultAnimationSpeed = 'normal',
  defaultReduceAnimations,
}: ThemeProviderProps) {
  const [theme, setTheme] = useState<ThemeId>(defaultTheme);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => resolveSystemTheme());
  const [customAccent, setCustomAccent] = useState<string | null>(defaultAccent ?? null);
  const [extensionTheme, setExtensionTheme] = useState<VscodeColorThemeOverride | null>(null);
  const [animationSpeed, setAnimationSpeed] = useState<AnimationSpeed>(defaultAnimationSpeed);
  const [reduceAnimations, setReduceAnimations] = useState<boolean>(
    () => defaultReduceAnimations ?? getSystemReducedMotion(),
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const colorMedia = window.matchMedia('(prefers-color-scheme: light)');
    const onColorChange = () => setSystemTheme(colorMedia?.matches ? 'light' : 'dark');
    colorMedia?.addEventListener?.('change', onColorChange);

    const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotionChange = () => {
      if (defaultReduceAnimations === undefined) {
        setReduceAnimations(motionMedia?.matches ?? false);
      }
    };
    motionMedia?.addEventListener?.('change', onMotionChange);

    return () => {
      colorMedia?.removeEventListener?.('change', onColorChange);
      motionMedia?.removeEventListener?.('change', onMotionChange);
    };
  }, [defaultReduceAnimations]);

  const resolvedTheme: ResolvedTheme = extensionTheme
    ? extensionTheme.type
    : theme === 'system'
      ? systemTheme
      : theme;
  const accent = customAccent
    ? customAccent
    : extensionTheme?.accent
      ? extensionTheme.accent
      : THEME_TOKENS[resolvedTheme].accent;

  useEffect(() => {
    const root = document.documentElement;
    const prevTheme = root.getAttribute('data-theme');
    let raf1 = 0;
    let raf2 = 0;
    if (prevTheme && prevTheme !== resolvedTheme) {
      root.classList.add('theme-switching');
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          root.classList.remove('theme-switching');
        });
      });
    }
    root.setAttribute('data-theme', resolvedTheme);
    root.style.setProperty('--ac', accent);
    const [r, g, b] = hexToRgbTuple(accent);
    root.style.setProperty('--ac-soft', `rgba(${r}, ${g}, ${b}, 0.2)`);
    root.style.setProperty('--ac-ring', `rgba(${r}, ${g}, ${b}, 0.42)`);
    root.style.setProperty('--hv-text', accent);
    const fg = contrastForegroundForHex(accent);
    root.style.setProperty('--ac-fg', fg);
    root.style.setProperty('--ac-sbar-fg', fg);
    root.style.setProperty(
      '--sbar-hv',
      fg.toLowerCase() === '#ffffff' ? 'rgba(255, 255, 255, 0.2)' : 'rgba(15, 17, 21, 0.14)',
    );
    root.style.setProperty('--motion-scale', String(getMotionScale(animationSpeed, reduceAnimations)));

    const extVars: Array<[string, string | undefined]> = [
      ['--bg', extensionTheme?.bg],
      ['--bg-lowest', extensionTheme?.bgLowest],
      ['--pn', extensionTheme?.panel],
      ['--bd', extensionTheme?.border],
      ['--tx', extensionTheme?.tx],
      ['--tx-sec', extensionTheme?.txSec],
      ['--syn-k', extensionTheme?.synK],
      ['--syn-s', extensionTheme?.synS],
      ['--syn-f', extensionTheme?.synF],
      ['--syn-c', extensionTheme?.synC],
      ['--syn-n', extensionTheme?.synN],
      ['--syn-t', extensionTheme?.synT],
      ['--sel-bg', extensionTheme?.selectionBg],
      ['--rs', extensionTheme?.statusBg],
      ['--tx-gutter', extensionTheme?.lineNumFg],
    ];
    for (const [key, val] of extVars) {
      if (val) root.style.setProperty(key, val);
      else root.style.removeProperty(key);
    }
    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      root.classList.remove('theme-switching');
    };
  }, [resolvedTheme, accent, animationSpeed, reduceAnimations, extensionTheme]);

  const handleSetTheme = useCallback((next: ThemeId) => {
    setExtensionTheme(null);
    setTheme(next);
  }, []);

  const handleSetAccent = useCallback((next: string) => {
    setCustomAccent(next);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      accent,
      animationSpeed,
      reduceAnimations,
      extensionTheme,
      setTheme: handleSetTheme,
      setAccent: handleSetAccent,
      setAnimationSpeed,
      setReduceAnimations,
      setExtensionTheme,
    }),
    [
      theme,
      resolvedTheme,
      accent,
      animationSpeed,
      reduceAnimations,
      extensionTheme,
      handleSetTheme,
      handleSetAccent,
    ],
  );

  return (
    <ThemeContext.Provider value={value}>
      <MotionProvider animationSpeed={animationSpeed} reduceAnimations={reduceAnimations}>
        {children}
      </MotionProvider>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}

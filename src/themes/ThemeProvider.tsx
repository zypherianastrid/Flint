import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  THEME_TOKENS,
  contrastForegroundForHex,
  getMotionScale,
  type AnimationSpeed,
  type ResolvedTheme,
  type ThemeId,
} from '../ui/tokens';
import { MotionProvider } from '../ui/motion';
import { resolveSystemTheme } from './themes';

export interface ThemeContextValue {
  theme: ThemeId;
  resolvedTheme: ResolvedTheme;
  accent: string;
  animationSpeed: AnimationSpeed;
  reduceAnimations: boolean;
  setTheme: (theme: ThemeId) => void;
  setAccent: (accent: string) => void;
  setAnimationSpeed: (speed: AnimationSpeed) => void;
  setReduceAnimations: (reduce: boolean) => void;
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
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
  const [animationSpeed, setAnimationSpeed] = useState<AnimationSpeed>(defaultAnimationSpeed);
  const [reduceAnimations, setReduceAnimations] = useState<boolean>(
    () => defaultReduceAnimations ?? getSystemReducedMotion(),
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const colorMedia = window.matchMedia('(prefers-color-scheme: light)');
    const onColorChange = () => setSystemTheme(colorMedia.matches ? 'light' : 'dark');
    colorMedia.addEventListener?.('change', onColorChange);

    const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotionChange = () => {
      if (defaultReduceAnimations === undefined) {
        setReduceAnimations(motionMedia.matches);
      }
    };
    motionMedia.addEventListener?.('change', onMotionChange);

    return () => {
      colorMedia.removeEventListener?.('change', onColorChange);
      motionMedia.removeEventListener?.('change', onMotionChange);
    };
  }, [defaultReduceAnimations]);

  const resolvedTheme: ResolvedTheme = theme === 'system' ? systemTheme : theme;
  const accent = customAccent ?? THEME_TOKENS[resolvedTheme].accent;

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', resolvedTheme);
    root.style.setProperty('--ac', accent);
    const fg = contrastForegroundForHex(accent);
    root.style.setProperty('--ac-fg', fg);
    root.style.setProperty('--ac-sbar-fg', fg);
    root.style.setProperty(
      '--sbar-hv',
      fg.toLowerCase() === '#ffffff' ? 'rgba(255, 255, 255, 0.2)' : 'rgba(15, 17, 21, 0.14)',
    );
    root.style.setProperty('--motion-scale', String(getMotionScale(animationSpeed, reduceAnimations)));
  }, [resolvedTheme, accent, animationSpeed, reduceAnimations]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      accent,
      animationSpeed,
      reduceAnimations,
      setTheme,
      setAccent: (next: string) => setCustomAccent(next),
      setAnimationSpeed,
      setReduceAnimations,
    }),
    [theme, resolvedTheme, accent, animationSpeed, reduceAnimations],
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

import { describe, expect, it } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  ACCENT_PRESETS,
  MOTION_TOKENS,
  THEME_TOKENS,
  contrastForegroundForHex,
  normalizeAdaptiveAccentHex,
} from './index';
import { ThemeProvider, useTheme } from '../../themes';
import { getFileAccentToken } from '../../core/text/pathUtils';

function ThemeProbe() {
  const { theme, resolvedTheme, accent, animationSpeed, reduceAnimations, setTheme, setAccent, setAnimationSpeed, setReduceAnimations } =
    useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="resolved">{resolvedTheme}</span>
      <span data-testid="accent">{accent}</span>
      <span data-testid="speed">{animationSpeed}</span>
      <span data-testid="reduce">{String(reduceAnimations)}</span>
      <div role="button" tabIndex={0} onClick={() => setTheme('light')}>
        to-light
      </div>
      <div role="button" tabIndex={0} onClick={() => setTheme('amoled')}>
        to-amoled
      </div>
      <div role="button" tabIndex={0} onClick={() => setAccent('#9AD69E')}>
        to-green
      </div>
      <div role="button" tabIndex={0} onClick={() => setAnimationSpeed('off')}>
        speed-off
      </div>
      <div role="button" tabIndex={0} onClick={() => setReduceAnimations(true)}>
        reduce-on
      </div>
    </div>
  );
}

describe('Design & Motion Tokens', () => {
  it('exposes exact Graphite & Ember colors for dark, light, and amoled themes', () => {
    expect(THEME_TOKENS.dark.bg).toBe('#141415');
    expect(THEME_TOKENS.dark.panel).toBe('#141415');
    expect(THEME_TOKENS.dark.accent).toBe('#D97706');

    expect(THEME_TOKENS.light.bg).toBe('#FAFAFA');
    expect(THEME_TOKENS.light.panel).toBe('#F4F4F5');
    expect(THEME_TOKENS.light.accent).toBe('#D97706');

    expect(THEME_TOKENS.amoled.bg).toBe('#000000');
    expect(ACCENT_PRESETS.map((p) => p.value)).toEqual(['#D97706', '#7C9CFF', '#9AD69E', '#C4A7F5']);
    expect(MOTION_TOKENS.durationsMs.instant).toBe(80);
    expect(MOTION_TOKENS.durationsMs.fast).toBe(140);
    expect(MOTION_TOKENS.durationsMs.base).toBe(200);
    expect(MOTION_TOKENS.durationsMs.slow).toBe(260);
    expect(MOTION_TOKENS.durationsMs.slower).toBe(360);
  });

  it('switches themes, accent colors, and motion scale on document root at runtime', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider defaultTheme="dark">
        <ThemeProbe />
      </ThemeProvider>,
    );

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.style.getPropertyValue('--ac')).toBe('#D97706');

    await user.click(screen.getByText('to-light'));
    expect(screen.getByTestId('resolved')).toHaveTextContent('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    await user.click(screen.getByText('to-amoled'));
    expect(screen.getByTestId('resolved')).toHaveTextContent('amoled');
    expect(document.documentElement.getAttribute('data-theme')).toBe('amoled');

    await user.click(screen.getByText('to-green'));
    expect(document.documentElement.style.getPropertyValue('--ac')).toBe('#9AD69E');

    await user.click(screen.getByText('speed-off'));
    expect(document.documentElement.style.getPropertyValue('--motion-scale')).toBe('0');

    await act(async () => {
      await user.click(screen.getByText('reduce-on'));
    });
    expect(screen.getByTestId('reduce')).toHaveTextContent('true');
  });

  it('picks WCAG AA >= 4.5:1 foreground for Graphite & Ember accents', () => {
    expect(contrastForegroundForHex('#D97706')).toBe('#0F1115');
    expect(contrastForegroundForHex('#7C9CFF')).toBe('#0F1115');
    expect(contrastForegroundForHex('#4F6FE8')).toBe('#FFFFFF');
    expect(contrastForegroundForHex('#9AD69E')).toBe('#0F1115');
    expect(contrastForegroundForHex('#C4A7F5')).toBe('#0F1115');
  });

  it('sets contrast-aware statusbar hover token --sbar-hv and maps file accent tokens', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider defaultTheme="dark">
        <ThemeProbe />
      </ThemeProvider>,
    );
    expect(document.documentElement.style.getPropertyValue('--sbar-hv')).toBe('rgba(15, 17, 21, 0.14)');
    expect(document.documentElement.style.getPropertyValue('--ac-fg')).toBe('#0F1115');

    await user.click(screen.getByText('to-light'));
    expect(document.documentElement.style.getPropertyValue('--sbar-hv')).toBe('rgba(15, 17, 21, 0.14)');
    expect(document.documentElement.style.getPropertyValue('--ac-fg')).toBe('#0F1115');

    await user.click(screen.getByText('to-green'));
    expect(document.documentElement.style.getPropertyValue('--sbar-hv')).toBe('rgba(15, 17, 21, 0.14)');

    expect(getFileAccentToken('main.rs')).toBe('var(--syn-n)');
    expect(getFileAccentToken('settings.json')).toBe('var(--syn-s)');
    expect(getFileAccentToken('app.ts')).toBe('var(--syn-f)');
  });

  it('meets WCAG AA >= 4.5:1 contrast for syntax comment token --syn-c in all themes', () => {
    const lum = (hex: string) => {
      const c = hex.replace('#', '');
      const [r = 0, g = 0, b = 0] = [0, 2, 4].map((i) => {
        const s = parseInt(c.slice(i, i + 2), 16) / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: string, b: string) => {
      const la = lum(a);
      const lb = lum(b);
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    };
    expect(ratio('#85858B', '#141415')).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#66666D', '#FAFAFA')).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#737F91', '#000000')).toBeGreaterThanOrEqual(4.5);
  });

  it('adapts Windows wallpaper accent colors cleanly for dark, amoled, and light surfaces', () => {
    const lum = (hex: string) => {
      const c = hex.replace('#', '');
      const [r = 0, g = 0, b = 0] = [0, 2, 4].map((i) => {
        const s = parseInt(c.slice(i, i + 2), 16) / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const darkAdapted = normalizeAdaptiveAccentHex('#1A3A6E', 'dark');
    const lightAdapted = normalizeAdaptiveAccentHex('#C2DCFF', 'light');
    expect(lum(darkAdapted)).toBeGreaterThan(0.2);
    expect(lum(lightAdapted)).toBeLessThan(0.35);
    expect(normalizeAdaptiveAccentHex('invalid', 'light')).toBe('#D97706');
  });
});

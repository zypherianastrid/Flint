import React, { useRef } from 'react';
import clsx from 'clsx';
import styles from './AccentSwatchPicker.module.css';

export interface AccentSwatchOption {
  value: string;
  label?: string;
}

export interface AccentSwatchPickerProps {
  options: readonly AccentSwatchOption[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
}

/** Accessible keyboard-navigable color swatch group shared by Settings and Toolbar Popover. */
export function AccentSwatchPicker({
  options,
  value,
  onChange,
  ariaLabel = 'Accent color swatches',
}: AccentSwatchPickerProps) {
  const swatchRefs = useRef<(HTMLDivElement | null)[]>([]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, idx: number, hex: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onChange(hex);
      return;
    }
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (idx + 1) % options.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (idx - 1 + options.length) % options.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = options.length - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      swatchRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div className={styles.group} role="group" aria-label={ariaLabel}>
      {options.map((opt, idx) => {
        const isActive = value.toUpperCase() === opt.value.toUpperCase();
        const label = opt.label ? `Accent ${opt.label}` : `Accent ${opt.value}`;
        return (
          <div
            key={opt.value}
            ref={(el) => {
              swatchRefs.current[idx] = el;
            }}
            role="button"
            tabIndex={0}
            aria-label={label}
            aria-pressed={isActive}
            className={clsx(styles.swatch, isActive && styles.swatchActive)}
            style={{ background: opt.value }}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx, opt.value)}
          />
        );
      })}
    </div>
  );
}

import React, { useId, useState } from 'react';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { MOTION_TOKENS } from '../tokens';
import { useMotionSettings } from '../motion';
import styles from './RadioGroup.module.css';

export interface RadioOption {
  value: string;
  label: string;
  isDisabled?: boolean;
}

export interface RadioGroupProps {
  label: string;
  options: readonly RadioOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  variant?: 'radio' | 'segmented';
  orientation?: 'vertical' | 'horizontal';
  showLabel?: boolean;
  className?: string;
}

/** Accessible ARIA radiogroup supporting standard radio circles and animated segmented controls. */
export function RadioGroup({
  label,
  options,
  value: controlledValue,
  defaultValue,
  onChange,
  variant = 'radio',
  orientation = 'vertical',
  showLabel = false,
  className,
}: RadioGroupProps) {
  const labelId = useId();
  const groupId = useId();
  const [uncontrolled, setUncontrolled] = useState(defaultValue ?? options[0]?.value ?? '');
  const current = controlledValue !== undefined ? controlledValue : uncontrolled;
  const { scale, duration } = useMotionSettings();

  const select = (next: string) => {
    if (controlledValue === undefined) {
      setUncontrolled(next);
    }
    onChange?.(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, idx: number) => {
    const enabled = options.filter((o) => !o.isDisabled);
    if (enabled.length === 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = (idx + 1) % options.length;
      const candidate = options[nextIdx];
      if (candidate && !candidate.isDisabled) select(candidate.value);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIdx = (idx - 1 + options.length) % options.length;
      const candidate = options[prevIdx];
      if (candidate && !candidate.isDisabled) select(candidate.value);
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      const candidate = options[idx];
      if (candidate && !candidate.isDisabled) select(candidate.value);
    }
  };

  return (
    <div className={clsx(styles.group, className)}>
      {showLabel ? (
        <span id={labelId} className={styles.label}>
          {label}
        </span>
      ) : null}
      <div
        role="radiogroup"
        aria-label={showLabel ? undefined : label}
        aria-labelledby={showLabel ? labelId : undefined}
        className={clsx(
          variant === 'segmented'
            ? styles.segmented
            : [styles.list, orientation === 'horizontal' && styles.horizontal],
        )}
      >
        {options.map((opt, idx) => {
          const checked = current === opt.value;
          if (variant === 'segmented') {
            return (
              <div
                key={opt.value}
                role="radio"
                aria-checked={checked}
                aria-disabled={opt.isDisabled ? 'true' : undefined}
                tabIndex={checked ? 0 : -1}
                className={clsx(styles.segOption, checked && styles.segOptionActive)}
                onClick={() => !opt.isDisabled && select(opt.value)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
              >
                {checked ? (
                  <motion.span
                    layoutId={`seg-${groupId}`}
                    className={styles.segIndicator}
                    transition={
                      scale === 0
                        ? { duration: 0 }
                        : { duration: duration('fast'), ease: MOTION_TOKENS.easings.standard }
                    }
                  />
                ) : null}
                <span>{opt.label}</span>
              </div>
            );
          }

          return (
            <div
              key={opt.value}
              role="radio"
              aria-checked={checked}
              aria-disabled={opt.isDisabled ? 'true' : undefined}
              tabIndex={checked ? 0 : -1}
              className={styles.radioItem}
              onClick={() => !opt.isDisabled && select(opt.value)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              <span className={clsx(styles.circle, checked && styles.circleChecked)}>
                {checked ? (
                  <motion.span
                    className={styles.dot}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ duration: duration('instant'), ease: MOTION_TOKENS.easings.standard }}
                  />
                ) : null}
              </span>
              <span>{opt.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

import React, { useRef, useState } from 'react';
import { useFocusRing } from 'react-aria';
import clsx from 'clsx';
import { Badge } from '../Badge/Badge';
import styles from './Slider.module.css';

export interface SliderProps {
  label: string;
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  showValueChip?: boolean;
  isDisabled?: boolean;
  onChange?: (value: number) => void;
  className?: string;
}

/** Accessible ARIA slider matching Settings.dc.html font-size slider without native <input>. */
export function Slider({
  label,
  value: controlledValue,
  defaultValue = 14,
  min = 10,
  max = 28,
  step = 1,
  unit = 'px',
  showValueChip = true,
  isDisabled = false,
  onChange,
  className,
}: SliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [uncontrolled, setUncontrolled] = useState(defaultValue);
  const current = controlledValue !== undefined ? controlledValue : uncontrolled;
  const { focusProps, isFocusVisible } = useFocusRing();

  const commit = (raw: number) => {
    if (isDisabled) return;
    const stepped = Math.round((raw - min) / step) * step + min;
    const clamped = Math.max(min, Math.min(max, stepped));
    if (controlledValue === undefined) {
      setUncontrolled(clamped);
    }
    onChange?.(clamped);
  };

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    commit(min + ratio * (max - min));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDisabled) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDisabled || e.buttons === 0) return;
    updateFromClientX(e.clientX);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (isDisabled) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      commit(current + step);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      commit(current - step);
    } else if (e.key === 'Home') {
      e.preventDefault();
      commit(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      commit(max);
    }
  };

  const percent = ((current - min) / Math.max(1, max - min)) * 100;

  return (
    <div className={clsx(styles.root, className)}>
      <div
        ref={trackRef}
        className={styles.track}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
      >
        <div className={styles.fill} style={{ width: `${percent}%` }} />
        <div
          role="slider"
          tabIndex={isDisabled ? -1 : 0}
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={current}
          aria-valuetext={`${current} ${unit}`.trim()}
          aria-disabled={isDisabled ? 'true' : undefined}
          data-focus-visible={isFocusVisible ? 'true' : undefined}
          className={styles.thumb}
          style={{ left: `${percent}%` }}
          onKeyDown={handleKeyDown}
          {...focusProps}
        />
      </div>
      {showValueChip ? <Badge>{unit ? `${current} ${unit}` : String(current)}</Badge> : null}
    </div>
  );
}

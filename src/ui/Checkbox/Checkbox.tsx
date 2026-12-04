import React, { useId, useState } from 'react';
import { useFocusRing } from 'react-aria';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { MOTION_TOKENS } from '../tokens';
import { useMotionSettings } from '../motion';
import styles from './Checkbox.module.css';

export interface CheckboxProps {
  label: string;
  isSelected?: boolean;
  defaultSelected?: boolean;
  isIndeterminate?: boolean;
  isDisabled?: boolean;
  onChange?: (selected: boolean) => void;
  className?: string;
}

/** Accessible ARIA checkbox rendered as a div with SVG path-draw check animation. */
export function Checkbox({
  label,
  isSelected: controlledSelected,
  defaultSelected = false,
  isIndeterminate = false,
  isDisabled = false,
  onChange,
  className,
}: CheckboxProps) {
  const labelId = useId();
  const [uncontrolled, setUncontrolled] = useState(defaultSelected);
  const selected = controlledSelected !== undefined ? controlledSelected : uncontrolled;
  const { duration } = useMotionSettings();
  const { focusProps, isFocusVisible } = useFocusRing();

  const toggle = () => {
    if (isDisabled) return;
    const next = !selected;
    if (controlledSelected === undefined) {
      setUncontrolled(next);
    }
    onChange?.(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === ' ') {
      e.preventDefault();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      toggle();
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === ' ') {
      e.preventDefault();
      toggle();
    }
  };

  return (
    <div
      role="checkbox"
      tabIndex={isDisabled ? -1 : 0}
      aria-checked={isIndeterminate ? 'mixed' : selected}
      aria-labelledby={labelId}
      aria-disabled={isDisabled ? 'true' : undefined}
      data-focus-visible={isFocusVisible ? 'true' : undefined}
      className={clsx(styles.root, isDisabled && styles.disabled, className)}
      onClick={toggle}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      {...focusProps}
    >
      <span className={clsx(styles.box, (selected || isIndeterminate) && styles.checked)}>
        {isIndeterminate ? (
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M2.5 6h7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        ) : selected ? (
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <motion.path
              d="M2.5 6.3L5 8.8L9.5 3.4"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: duration('fast'), ease: MOTION_TOKENS.easings.decelerate }}
            />
          </svg>
        ) : null}
      </span>
      <span id={labelId}>{label}</span>
    </div>
  );
}

import React, { useId, useState } from 'react';
import { useFocusRing } from 'react-aria';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { useMotionSettings } from '../motion';
import styles from './Switch.module.css';

export interface SwitchProps {
  label?: string;
  ariaLabel?: string;
  isSelected?: boolean;
  defaultSelected?: boolean;
  isDisabled?: boolean;
  onChange?: (selected: boolean) => void;
  className?: string;
}

/** Animated pill toggle switch matching Settings.dc.html .sw without native inputs. */
export function Switch({
  label,
  ariaLabel,
  isSelected: controlledSelected,
  defaultSelected = false,
  isDisabled = false,
  onChange,
  className,
}: SwitchProps) {
  const labelId = useId();
  const [uncontrolled, setUncontrolled] = useState(defaultSelected);
  const selected = controlledSelected !== undefined ? controlledSelected : uncontrolled;
  const { scale, duration } = useMotionSettings();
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
      role="switch"
      tabIndex={isDisabled ? -1 : 0}
      aria-checked={selected}
      aria-label={label ? undefined : ariaLabel}
      aria-labelledby={label ? labelId : undefined}
      aria-disabled={isDisabled ? 'true' : undefined}
      data-focus-visible={isFocusVisible ? 'true' : undefined}
      className={clsx(styles.root, isDisabled && styles.disabled, className)}
      onClick={toggle}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      {...focusProps}
    >
      <div className={clsx(styles.track, selected && styles.on)}>
        <motion.span
          className={styles.thumb}
          animate={{ x: selected ? 16 : 0 }}
          transition={
            scale === 0
              ? { duration: 0 }
              : { type: 'spring', stiffness: 520, damping: 34, duration: duration('fast') }
          }
        />
      </div>
      {label ? (
        <span id={labelId} className={styles.label}>
          {label}
        </span>
      ) : null}
    </div>
  );
}

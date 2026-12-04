import { useId, useState } from 'react';
import clsx from 'clsx';
import { IconButton } from '../IconButton/IconButton';
import { TextInputPrimitive } from '../TextField/TextInputPrimitive';
import styles from './NumberField.module.css';

export interface NumberFieldProps {
  label: string;
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  step?: number;
  isDisabled?: boolean;
  autoFocus?: boolean;
  onChange?: (value: number) => void;
  onEnter?: () => void;
  className?: string;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/** Numeric stepper field with accessible div buttons and TextInputPrimitive. */
export function NumberField({
  label,
  value: controlledValue,
  defaultValue = 0,
  min = Number.NEGATIVE_INFINITY,
  max = Number.POSITIVE_INFINITY,
  step = 1,
  isDisabled = false,
  autoFocus = false,
  onChange,
  onEnter,
  className,
}: NumberFieldProps) {
  const labelId = useId();
  const [uncontrolled, setUncontrolled] = useState(defaultValue);
  const current = controlledValue !== undefined ? controlledValue : uncontrolled;

  const commit = (next: number) => {
    const clamped = clamp(next, min, max);
    if (controlledValue === undefined) {
      setUncontrolled(clamped);
    }
    onChange?.(clamped);
  };

  return (
    <div className={clsx(styles.wrapper, className)}>
      <span id={labelId} className={styles.label}>
        {label}
      </span>
      <div className={styles.box}>
        <IconButton
          icon="minus"
          label={`Decrease ${label}`}
          size="sm"
          isDisabled={isDisabled || current <= min}
          onPress={() => commit(current - step)}
        />
        <TextInputPrimitive
          role="spinbutton"
          value={String(current)}
          ariaLabelledBy={labelId}
          isDisabled={isDisabled}
          autoFocus={autoFocus}
          className={styles.inputWrap}
          onEnter={onEnter ? () => onEnter() : undefined}
          onChange={(raw) => {
            const parsed = Number(raw);
            if (!Number.isNaN(parsed)) {
              commit(parsed);
            }
          }}
        />
        <IconButton
          icon="plus"
          label={`Increase ${label}`}
          size="sm"
          isDisabled={isDisabled || current >= max}
          onPress={() => commit(current + step)}
        />
      </div>
    </div>
  );
}

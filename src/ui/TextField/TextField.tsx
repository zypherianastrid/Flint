import React, { useId } from 'react';
import clsx from 'clsx';
import { TextInputPrimitive } from './TextInputPrimitive';
import styles from './TextField.module.css';

export interface TextFieldProps {
  label?: string;
  ariaLabel?: string;
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  description?: string;
  errorMessage?: string;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  autoFocus?: boolean;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  onChange?: (value: string) => void;
  onEnter?: (value: string) => void;
  className?: string;
}

/** Accessible single-line text field backed by encapsulated TextInputPrimitive. */
export function TextField({
  label,
  ariaLabel,
  value,
  defaultValue,
  placeholder,
  description,
  errorMessage,
  isDisabled = false,
  isReadOnly = false,
  autoFocus = false,
  leftSlot,
  rightSlot,
  onChange,
  onEnter,
  className,
}: TextFieldProps) {
  const labelId = useId();
  const descId = useId();
  const errId = useId();

  return (
    <div className={clsx(styles.field, className)}>
      {label ? (
        <span id={labelId} className={styles.label}>
          {label}
        </span>
      ) : null}
      <div
        className={clsx(
          styles.control,
          errorMessage && styles.invalid,
          isDisabled && styles.disabled,
        )}
      >
        {leftSlot}
        <TextInputPrimitive
          value={value}
          defaultValue={defaultValue}
          placeholder={placeholder}
          ariaLabel={label ? undefined : ariaLabel}
          ariaLabelledBy={label ? labelId : undefined}
          ariaDescribedBy={errorMessage ? errId : description ? descId : undefined}
          isDisabled={isDisabled}
          isReadOnly={isReadOnly}
          autoFocus={autoFocus}
          onChange={onChange}
          onEnter={onEnter}
        />
        {rightSlot}
      </div>
      {errorMessage ? (
        <span id={errId} className={styles.error}>
          {errorMessage}
        </span>
      ) : description ? (
        <span id={descId} className={styles.description}>
          {description}
        </span>
      ) : null}
    </div>
  );
}

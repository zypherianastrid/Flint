import React, { useEffect, useId, useRef, useState } from 'react';
import clsx from 'clsx';
import styles from './TextField.module.css';

export interface TextInputPrimitiveProps {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  onEnter?: (value: string) => void;
  onEscape?: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  autoFocus?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  ariaControls?: string;
  ariaExpanded?: boolean;
  ariaAutoComplete?: 'none' | 'inline' | 'list' | 'both';
  role?: 'textbox' | 'combobox' | 'searchbox' | 'spinbutton';
  isDisabled?: boolean;
  isReadOnly?: boolean;
  multiline?: boolean;
  className?: string;
  inputClassName?: string;
  id?: string;
  dataTestId?: string;
}

/**
 * Single encapsulated text-input primitive built on a contentEditable div
 * so no raw <input> or <textarea> element ever enters the DOM.
 */
export function TextInputPrimitive({
  value: controlledValue,
  defaultValue = '',
  onChange,
  onEnter,
  onEscape,
  onKeyDown,
  onFocus,
  onBlur,
  autoFocus = false,
  placeholder,
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
  ariaControls,
  ariaExpanded,
  ariaAutoComplete,
  role = 'textbox',
  isDisabled = false,
  isReadOnly = false,
  multiline = false,
  className,
  inputClassName,
  id: providedId,
  dataTestId,
}: TextInputPrimitiveProps) {
  const autoId = useId();
  const id = providedId ?? autoId;
  const isControlled = controlledValue !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const currentValue = isControlled ? controlledValue : uncontrolledValue;
  const editableRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = editableRef.current;
    if (!el) return;
    if ((el.textContent ?? '') !== currentValue) {
      el.textContent = currentValue;
    }
  }, [currentValue]);

  // [OPTIMASI-#6] Support dialog autofocus without forcing extra Tab/click steps.
  useEffect(() => {
    if (!autoFocus || isDisabled) return;
    const el = editableRef.current;
    if (!el) return;
    const timer = window.setTimeout(() => {
      el.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }, 10);
    return () => window.clearTimeout(timer);
  }, [autoFocus, isDisabled]);

  const commitText = (next: string) => {
    const sanitized = multiline ? next.replace(/\r\n/g, '\n') : next.replace(/[\r\n]+/g, '');
    if (!isControlled) {
      setUncontrolledValue(sanitized);
    }
    onChange?.(sanitized);
  };

  const handleInput = (e: React.FormEvent<HTMLDivElement>) => {
    if (isDisabled || isReadOnly) return;
    const raw = e.currentTarget.textContent ?? '';
    const sanitized = multiline ? raw.replace(/\r\n/g, '\n') : raw.replace(/[\r\n]+/g, '');
    if (raw !== sanitized) {
      e.currentTarget.textContent = sanitized;
    }
    commitText(sanitized);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (isDisabled) return;
    onKeyDown?.(e);
    if (e.defaultPrevented) return;
    if (e.key === 'Enter' && !multiline) {
      e.preventDefault();
      onEnter?.(currentValue);
      return;
    }
    if (e.key === 'Escape') {
      onEscape?.();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (isDisabled || isReadOnly) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    const rawClip = e.clipboardData.getData('text/plain');
    const text = multiline ? rawClip.replace(/\r\n/g, '\n') : rawClip.replace(/[\r\n]+/g, ' ');
    const el = editableRef.current;
    if (!el) return;
    const next = (el.textContent ?? '') + text;
    el.textContent = next;
    commitText(next);
  };

  return (
    <div className={clsx(styles.primitiveWrap, className)}>
      {currentValue.length === 0 && placeholder ? (
        <span className={styles.placeholder} aria-hidden="true">
          {placeholder}
        </span>
      ) : null}
      <div
        ref={editableRef}
        id={id}
        data-testid={dataTestId}
        role={role}
        tabIndex={isDisabled ? -1 : 0}
        contentEditable={!isDisabled && !isReadOnly}
        suppressContentEditableWarning
        aria-multiline={role === 'textbox' ? (multiline ? 'true' : 'false') : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-controls={ariaControls}
        aria-expanded={ariaExpanded}
        aria-autocomplete={ariaAutoComplete}
        aria-disabled={isDisabled ? 'true' : undefined}
        aria-readonly={isReadOnly ? 'true' : undefined}
        spellCheck={false}
        className={clsx(styles.editable, inputClassName)}
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onFocus={onFocus}
        onBlur={onBlur}
      />
    </div>
  );
}

import React, { useId, useMemo, useState } from 'react';
import {
  autoUpdate,
  flip,
  offset,
  shift,
  size,
  useDismiss,
  useFloating,
  useInteractions,
  FloatingPortal,
} from '@floating-ui/react';
import clsx from 'clsx';
import { Icon } from '../Icon/Icon';
import { Presence } from '../motion';
import { TextInputPrimitive } from '../TextField/TextInputPrimitive';
import styles from './Combobox.module.css';

export interface ComboboxOption {
  value: string;
  label: string;
}

export interface ComboboxProps {
  label: string;
  options: readonly ComboboxOption[];
  value?: string;
  placeholder?: string;
  showLabel?: boolean;
  onChange?: (value: string) => void;
  className?: string;
}

/** Filterable combobox built on TextInputPrimitive + Floating UI + Presence. */
export function Combobox({
  label,
  options,
  value,
  placeholder = 'Filter…',
  showLabel = false,
  onChange,
  className,
}: ComboboxProps) {
  const labelId = useId();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q));
  }, [options, query]);

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(6),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      size({
        apply({ rects, elements }) {
          Object.assign(elements.floating.style, {
            minWidth: `${rects.reference.width}px`,
          });
        },
      }),
    ],
  });

  const dismiss = useDismiss(context);
  const { getFloatingProps } = useInteractions([dismiss]);

  const pick = (opt: ComboboxOption) => {
    onChange?.(opt.value);
    setQuery(opt.label);
    setOpen(false);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (filtered.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIdx(0);
      } else {
        setActiveIdx((prev) => (prev + 1) % filtered.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIdx(filtered.length - 1);
      } else {
        setActiveIdx((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === 'Home' && open) {
      e.preventDefault();
      setActiveIdx(0);
    } else if (e.key === 'End' && open) {
      e.preventDefault();
      setActiveIdx(filtered.length - 1);
    }
  };

  return (
    <div className={clsx(styles.wrapper, className)}>
      {showLabel ? (
        <span id={labelId} className={styles.label}>
          {label}
        </span>
      ) : null}
      <div ref={refs.setReference} className={styles.box}>
        <TextInputPrimitive
          value={query}
          placeholder={options.find((o) => o.value === value)?.label ?? placeholder}
          ariaLabel={showLabel ? undefined : label}
          ariaLabelledBy={showLabel ? labelId : undefined}
          ariaControls={open ? listId : undefined}
          ariaExpanded={open}
          onFocus={() => setOpen(true)}
          onKeyDown={handleInputKeyDown}
          onChange={(next) => {
            setQuery(next);
            setActiveIdx(0);
            setOpen(true);
          }}
          onEnter={() => {
            const target = filtered[activeIdx];
            if (target) pick(target);
          }}
          onEscape={() => setOpen(false)}
        />
        <Icon name="chevron-down" size={14} className={styles.chevron} />
      </div>

      <FloatingPortal>
        {open ? (
          <div ref={refs.setFloating} className={styles.floating} style={floatingStyles} {...getFloatingProps()}>
            <Presence present={open} variant="slideDown" duration="fast">
              <div id={listId} role="listbox" aria-label={label} className={styles.menu}>
                {filtered.length === 0 ? (
                  <div className={styles.empty}>No matches</div>
                ) : (
                  filtered.map((opt, idx) => (
                    <div
                      key={opt.value}
                      role="option"
                      aria-selected={opt.value === value}
                      className={clsx(styles.option, idx === activeIdx && styles.optionActive)}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => pick(opt)}
                    >
                      <span>{opt.label}</span>
                      {opt.value === value ? (
                        <Icon name="check" size={14} className={styles.checkIcon} />
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </Presence>
          </div>
        ) : null}
      </FloatingPortal>
    </div>
  );
}

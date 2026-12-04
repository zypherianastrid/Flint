import { useId, useRef, useState } from 'react';
import {
  autoUpdate,
  flip,
  offset,
  shift,
  size,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useListNavigation,
  FloatingPortal,
} from '@floating-ui/react';
import clsx from 'clsx';
import { Icon } from '../Icon/Icon';
import { Presence } from '../motion';
import styles from './Select.module.css';

export interface SelectOption {
  value: string;
  label: string;
  isDisabled?: boolean;
}

export interface SelectProps {
  label: string;
  options: readonly SelectOption[];
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  showLabel?: boolean;
  isDisabled?: boolean;
  onChange?: (value: string) => void;
  className?: string;
}

/** Accessible custom dropdown built on Floating UI + Presence with zero native <select>. */
export function Select({
  label,
  options,
  value: controlledValue,
  defaultValue,
  placeholder = 'Select…',
  showLabel = false,
  isDisabled = false,
  onChange,
  className,
}: SelectProps) {
  const labelId = useId();
  const listboxId = useId();
  const [uncontrolled, setUncontrolled] = useState(defaultValue ?? options[0]?.value ?? '');
  const current = controlledValue !== undefined ? controlledValue : uncontrolled;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const listRef = useRef<Array<HTMLDivElement | null>>([]);

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: (next) => {
      if (!isDisabled) setOpen(next);
    },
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

  const click = useClick(context);
  const dismiss = useDismiss(context);
  const listNav = useListNavigation(context, {
    listRef,
    activeIndex,
    onNavigate: setActiveIndex,
    loop: true,
  });

  const { getReferenceProps, getFloatingProps, getItemProps } = useInteractions([
    click,
    dismiss,
    listNav,
  ]);

  const selectedOption = options.find((o) => o.value === current);

  const choose = (val: string) => {
    if (controlledValue === undefined) {
      setUncontrolled(val);
    }
    onChange?.(val);
    setOpen(false);
  };

  return (
    <div className={clsx(styles.wrapper, className)}>
      {showLabel ? (
        <span id={labelId} className={styles.label}>
          {label}
        </span>
      ) : null}
      <div
        ref={refs.setReference}
        role="combobox"
        tabIndex={isDisabled ? -1 : 0}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={showLabel ? undefined : `${label}: ${selectedOption?.label ?? placeholder}`}
        aria-labelledby={showLabel ? labelId : undefined}
        aria-disabled={isDisabled ? 'true' : undefined}
        className={styles.trigger}
        {...getReferenceProps()}
      >
        <span className={styles.triggerText}>{selectedOption ? selectedOption.label : placeholder}</span>
        <Icon name="chevron-down" size={14} className={styles.chevron} />
      </div>

      <FloatingPortal>
        {open ? (
          <div ref={refs.setFloating} className={styles.floating} style={floatingStyles} {...getFloatingProps()}>
            <Presence present={open} variant="slideDown" duration="fast">
              <div id={listboxId} role="listbox" aria-label={label} className={styles.menu}>
                {options.map((opt, index) => {
                  const isSelected = opt.value === current;
                  const isActive = activeIndex === index;
                  return (
                    <div
                      key={opt.value}
                      ref={(node) => {
                        listRef.current[index] = node;
                      }}
                      role="option"
                      tabIndex={isActive ? 0 : -1}
                      aria-selected={isSelected}
                      aria-disabled={opt.isDisabled ? 'true' : undefined}
                      className={clsx(styles.option, (isActive || isSelected) && styles.optionActive)}
                      {...getItemProps({
                        onClick() {
                          if (!opt.isDisabled) choose(opt.value);
                        },
                        onKeyDown(e) {
                          if ((e.key === 'Enter' || e.key === ' ') && !opt.isDisabled) {
                            e.preventDefault();
                            choose(opt.value);
                          }
                        },
                      })}
                    >
                      <span>{opt.label}</span>
                      {isSelected ? <Icon name="check" size={14} className={styles.checkIcon} /> : null}
                    </div>
                  );
                })}
              </div>
            </Presence>
          </div>
        ) : null}
      </FloatingPortal>
    </div>
  );
}

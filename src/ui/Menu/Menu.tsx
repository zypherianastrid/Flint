import React, { useEffect, useRef } from 'react';
import clsx from 'clsx';
import { Icon, type IconName } from '../Icon/Icon';
import { Divider } from '../Divider/Divider';
import { usePopoverClose } from '../Popover/PopoverContext';
import styles from './Menu.module.css';

export type MenuEntry =
  | {
      id: string;
      type?: 'item';
      label: string;
      shortcut?: string;
      icon?: IconName;
      isDisabled?: boolean;
      hasSubmenu?: boolean;
      onSelect?: () => void;
    }
  | {
      id: string;
      type: 'separator';
    };

export interface MenuProps {
  items: readonly MenuEntry[];
  ariaLabel?: string;
  onItemSelect?: () => void;
  autoFocusFirst?: boolean;
  onHorizontalNav?: (dir: 'prev' | 'next') => void;
  className?: string;
}

/** Styled menu list matching Split.dc.html .mi with shortcuts, separators, and keyboard navigation. */
export function Menu({
  items,
  ariaLabel = 'Menu',
  onItemSelect,
  autoFocusFirst = false,
  onHorizontalNav,
  className,
}: MenuProps) {
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const closePopover = usePopoverClose();

  const enabledIndices = items
    .map((entry, idx) => (entry.type !== 'separator' && !entry.isDisabled ? idx : -1))
    .filter((idx) => idx >= 0);

  useEffect(() => {
    if (!autoFocusFirst || enabledIndices.length === 0) return;
    const firstIdx = enabledIndices[0];
    if (firstIdx !== undefined) {
      itemRefs.current[firstIdx]?.focus();
    }
  }, [autoFocusFirst, items]);

  const moveFocus = (currentIdx: number, delta: 1 | -1 | 'first' | 'last') => {
    if (enabledIndices.length === 0) return;
    if (delta === 'first') {
      itemRefs.current[enabledIndices[0]!]?.focus();
      return;
    }
    if (delta === 'last') {
      itemRefs.current[enabledIndices[enabledIndices.length - 1]!]?.focus();
      return;
    }
    const pos = enabledIndices.indexOf(currentIdx);
    const nextPos = pos < 0 ? 0 : (pos + delta + enabledIndices.length) % enabledIndices.length;
    const targetIdx = enabledIndices[nextPos];
    if (targetIdx !== undefined) {
      itemRefs.current[targetIdx]?.focus();
    }
  };

  return (
    <div role="menu" aria-label={ariaLabel} className={clsx(styles.menu, className)}>
      {items.map((entry, idx) => {
        if (entry.type === 'separator') {
          return <Divider key={entry.id} orientation="horizontal" />;
        }
        return (
          <div
            key={entry.id}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            role="menuitem"
            tabIndex={entry.isDisabled ? -1 : 0}
            aria-disabled={entry.isDisabled ? 'true' : undefined}
            className={clsx(styles.item, entry.isDisabled && styles.itemDisabled)}
            onClick={() => {
              if (entry.isDisabled) return;
              entry.onSelect?.();
              onItemSelect?.();
              closePopover?.();
            }}
            onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
              if ((e.key === 'Enter' || e.key === ' ') && !entry.isDisabled) {
                e.preventDefault();
                entry.onSelect?.();
                onItemSelect?.();
                closePopover?.();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                moveFocus(idx, 1);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                moveFocus(idx, -1);
              } else if (e.key === 'Home') {
                e.preventDefault();
                moveFocus(idx, 'first');
              } else if (e.key === 'End') {
                e.preventDefault();
                moveFocus(idx, 'last');
              } else if (e.key === 'ArrowRight' && onHorizontalNav) {
                e.preventDefault();
                onHorizontalNav('next');
              } else if (e.key === 'ArrowLeft' && onHorizontalNav) {
                e.preventDefault();
                onHorizontalNav('prev');
              }
            }}
          >
            <span className={styles.itemLeft}>
              {entry.icon ? <Icon name={entry.icon} size={14} /> : null}
              <span>{entry.label}</span>
            </span>
            {entry.hasSubmenu ? (
              <span className={styles.shortcut}>▸</span>
            ) : entry.shortcut ? (
              <span className={styles.shortcut}>{entry.shortcut}</span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

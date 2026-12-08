import { useEffect, useMemo, useState } from 'react';
import { Command } from 'cmdk';
import { FloatingPortal } from '@floating-ui/react';
import { motion } from 'motion/react';
import { fuzzyFilter } from '../../core/fuzzy';
import { Kbd } from '../Kbd/Kbd';
import { FileIcon } from '../FileIcon/FileIcon';
import { Presence, useMotionSettings } from '../motion';
import { MOTION_TOKENS } from '../tokens';
import { TextInputPrimitive } from '../TextField/TextInputPrimitive';
import styles from './CommandPalette.module.css';

export interface CommandPaletteItem {
  id: string;
  title: string;
  subtitle?: string;
  group: string;
  shortcut?: string;
  filename?: string;
  keywords?: readonly string[];
  onSelect: () => void;
}

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  items: readonly CommandPaletteItem[];
  recentIds?: readonly string[];
  placeholder?: string;
  ariaLabel?: string;
  emptyMessage?: string;
  footerHints?: {
    nav: string;
    run: string;
    close: string;
  };
}

/** Command Palette backed by cmdk + Fuse.js fuzzy ranking matching Palette.dc.html. */
export function CommandPalette({
  isOpen,
  onClose,
  items,
  recentIds = [],
  placeholder = 'Type a command…',
  ariaLabel = 'Command Palette',
  emptyMessage = 'No matching commands',
  footerHints = { nav: 'navigate', run: 'run', close: 'close' },
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedValue, setSelectedValue] = useState<string>('');
  const { scale, duration } = useMotionSettings();

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const grouped = useMemo(() => {
    const q = query.trim();
    if (!q) {
      const map = new Map<string, CommandPaletteItem[]>();
      if (recentIds.length > 0) {
        const recentItems = recentIds
          .map((id) => items.find((item) => item.id === id))
          .filter((x): x is CommandPaletteItem => Boolean(x));
        if (recentItems.length > 0) {
          map.set('RECENT', recentItems);
        }
      }
      for (const item of items) {
        const list = map.get(item.group) ?? [];
        list.push(item);
        map.set(item.group, list);
      }
      return Array.from(map.entries());
    }

    const fuzzy = fuzzyFilter(items, q, {
      keys: [
        { name: 'title', weight: 0.6 },
        { name: 'subtitle', weight: 0.15 },
        { name: 'group', weight: 0.15 },
        { name: 'keywords', weight: 0.1 },
      ],
    });
    const map = new Map<string, CommandPaletteItem[]>();
    for (const res of fuzzy) {
      const list = map.get(res.item.group) ?? [];
      list.push(res.item);
      map.set(res.item.group, list);
    }
    return Array.from(map.entries());
  }, [items, query, recentIds]);

  const flatItems = useMemo(() => grouped.flatMap(([, list]) => list), [grouped]);

  useEffect(() => {
    if (flatItems.length === 0) {
      setSelectedValue('');
      return;
    }
    if (!flatItems.some((item) => item.id === selectedValue)) {
      setSelectedValue(flatItems[0]!.id);
    }
  }, [flatItems, selectedValue]);

  return (
    <FloatingPortal>
      <Presence present={isOpen} variant="fade" duration="fast">
        <div
          className={styles.backdrop}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel}
            initial={
              scale === 0
                ? { opacity: 1, scale: 1, y: 0 }
                : { opacity: 0, scale: MOTION_TOKENS.scales.enter, y: -8 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              scale === 0
                ? { opacity: 0 }
                : { opacity: 0, scale: MOTION_TOKENS.scales.enter, y: -8 }
            }
            transition={{ duration: duration('base'), ease: MOTION_TOKENS.easings.standard }}
            className={styles.palette}
          >
            <Command shouldFilter={false} value={selectedValue} onValueChange={setSelectedValue}>
              <div className={styles.inputRow}>
                <span className={styles.promptGlyph} aria-hidden="true">
                  &gt;
                </span>
                {/* [OPTIMASI-#6] Autofocus command query + ArrowUp/ArrowDown keyboard navigation */}
                <TextInputPrimitive
                  value={query}
                  onChange={setQuery}
                  placeholder={placeholder}
                  ariaLabel="Command query"
                  inputClassName={styles.inputText}
                  autoFocus={isOpen}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                      e.preventDefault();
                      if (flatItems.length === 0) return;
                      const idx = flatItems.findIndex((i) => i.id === selectedValue);
                      const delta = e.key === 'ArrowDown' ? 1 : -1;
                      const nextIdx = idx < 0 ? 0 : (idx + delta + flatItems.length) % flatItems.length;
                      setSelectedValue(flatItems[nextIdx]!.id);
                    }
                  }}
                  onEnter={() => {
                    const first = flatItems[0];
                    const active =
                      flatItems.find((i) => i.id === selectedValue) ?? first;
                    if (active) {
                      active.onSelect();
                      onClose();
                    }
                  }}
                  onEscape={onClose}
                />
                <div
                  role="button"
                  tabIndex={0}
                  className={styles.escBadgeBtn}
                  onClick={onClose}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onClose();
                    }
                  }}
                  aria-label="Close palette"
                >
                  <Kbd size="sm">Esc</Kbd>
                </div>
              </div>

              <div tabIndex={0} className={styles.listScroll} aria-label="Command list">
                <Command.List className={styles.list}>
                {grouped.length === 0 ? (
                  <Command.Empty className={styles.empty}>{emptyMessage}</Command.Empty>
                ) : (
                  grouped.map(([groupName, groupItems]) => (
                    <Command.Group
                      key={groupName}
                      heading={<div className={styles.groupHeading}>{groupName}</div>}
                    >
                      {groupItems.map((item) => (
                        <Command.Item
                          key={item.id}
                          value={item.id}
                          className={styles.row}
                          onSelect={() => {
                            item.onSelect();
                            onClose();
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            {item.filename ? <FileIcon filename={item.filename} size={14} /> : null}
                            <span>{item.title}</span>
                            {item.subtitle ? (
                              <span
                                style={{
                                  fontSize: 11,
                                  color: 'var(--tx-dim)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {item.subtitle}
                              </span>
                            ) : null}
                          </span>
                          {item.shortcut ? <Kbd>{item.shortcut}</Kbd> : null}
                        </Command.Item>
                      ))}
                    </Command.Group>
                  ))
                )}
                </Command.List>
              </div>

              <div className={styles.footer}>
                <span>↑↓ {footerHints.nav}</span>
                <span>↵ {footerHints.run}</span>
                <span>esc {footerHints.close}</span>
              </div>
            </Command>
          </motion.div>
        </div>
      </Presence>
    </FloatingPortal>
  );
}

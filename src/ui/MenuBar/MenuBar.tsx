import { useEffect, useRef, useState } from 'react';
import {
  autoUpdate,
  flip,
  offset,
  shift,
  useFloating,
  FloatingPortal,
} from '@floating-ui/react';
import clsx from 'clsx';
import { Menu, type MenuEntry } from '../Menu/Menu';
import { Presence } from '../motion';
import styles from './MenuBar.module.css';

export interface MenuBarMenu {
  id: string;
  label: string;
  items: readonly MenuEntry[];
}

export interface MenuBarProps {
  menus: readonly MenuBarMenu[];
  className?: string;
}

/** Top application menubar matching Main.dc.html (File, Edit, Search, View...) with full keyboard nav. */
export function MenuBar({ menus, className }: MenuBarProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [focusFirstItem, setFocusFirstItem] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const activeMenu = menus.find((m) => m.id === openMenuId) ?? null;

  const { refs, floatingStyles } = useFloating({
    open: Boolean(activeMenu),
    placement: 'bottom-start',
    whileElementsMounted: autoUpdate,
    middleware: [offset(4), flip(), shift({ padding: 8 })],
  });

  useEffect(() => {
    if (!openMenuId) return;
    const target = triggerRefs.current[openMenuId];
    if (target) refs.setReference(target);
  }, [openMenuId, refs]);

  useEffect(() => {
    if (!openMenuId) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !rootRef.current?.contains(target) &&
        !refs.floating.current?.contains(target)
      ) {
        setOpenMenuId(null);
        setFocusFirstItem(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const currentId = openMenuId;
        setOpenMenuId(null);
        setFocusFirstItem(false);
        if (currentId) triggerRefs.current[currentId]?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenuId, refs.floating]);

  const switchMenuByOffset = (currentIdx: number, delta: 1 | -1, shouldOpen: boolean) => {
    if (menus.length === 0) return;
    const nextIdx = (currentIdx + delta + menus.length) % menus.length;
    const nextMenu = menus[nextIdx];
    if (!nextMenu) return;
    setFocusFirstItem(false);
    if (shouldOpen) {
      setOpenMenuId(nextMenu.id);
    }
    triggerRefs.current[nextMenu.id]?.focus();
  };

  return (
    <div ref={rootRef} role="menubar" aria-label="Application menu" className={clsx(styles.menubar, className)}>
      {menus.map((menu, idx) => {
        const isOpen = openMenuId === menu.id;
        return (
          <div
            key={menu.id}
            ref={(node) => {
              triggerRefs.current[menu.id] = node;
            }}
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={isOpen}
            tabIndex={0}
            className={clsx(styles.trigger, isOpen && styles.triggerOpen)}
            onClick={() => {
              setFocusFirstItem(false);
              setOpenMenuId(isOpen ? null : menu.id);
            }}
            onMouseEnter={() => {
              if (openMenuId !== null) {
                setFocusFirstItem(false);
                setOpenMenuId(menu.id);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setFocusFirstItem(true);
                setOpenMenuId(isOpen ? null : menu.id);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setFocusFirstItem(true);
                setOpenMenuId(menu.id);
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                switchMenuByOffset(idx, 1, true);
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                switchMenuByOffset(idx, -1, true);
              }
            }}
          >
            {menu.label}
          </div>
        );
      })}

      <FloatingPortal>
        {activeMenu ? (
          <div ref={refs.setFloating} className={styles.floating} style={floatingStyles}>
            <Presence present={true} variant="slideDown" duration="fast">
              <Menu
                key={activeMenu.id}
                items={activeMenu.items}
                ariaLabel={activeMenu.label}
                autoFocusFirst={focusFirstItem}
                onHorizontalNav={(dir) => {
                  const idx = menus.findIndex((m) => m.id === activeMenu.id);
                  if (idx >= 0) switchMenuByOffset(idx, dir === 'next' ? 1 : -1, true);
                }}
                onItemSelect={() => {
                  setOpenMenuId(null);
                  setFocusFirstItem(false);
                }}
              />
            </Presence>
          </div>
        ) : null}
      </FloatingPortal>
    </div>
  );
}

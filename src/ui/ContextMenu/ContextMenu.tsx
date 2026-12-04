import React from 'react';
import * as RadixContextMenu from '@radix-ui/react-context-menu';
import clsx from 'clsx';
import { Icon } from '../Icon/Icon';
import { Divider } from '../Divider/Divider';
import type { MenuEntry } from '../Menu/Menu';
import menuStyles from '../Menu/Menu.module.css';

export interface ContextMenuProps {
  items: readonly MenuEntry[];
  children: React.ReactNode;
}

/** Right-click context menu built on @radix-ui/react-context-menu using asChild div primitives. */
export function ContextMenu({ items, children }: ContextMenuProps) {
  return (
    <RadixContextMenu.Root>
      <RadixContextMenu.Trigger asChild>
        <div className={menuStyles.contentsTrigger}>{children}</div>
      </RadixContextMenu.Trigger>
      <RadixContextMenu.Portal>
        <RadixContextMenu.Content asChild>
          <div className={clsx(menuStyles.menu, menuStyles.contextMenu)}>
            {items.map((entry) => {
              if (entry.type === 'separator') {
                return (
                  <RadixContextMenu.Separator key={entry.id} asChild>
                    <div>
                      <Divider orientation="horizontal" />
                    </div>
                  </RadixContextMenu.Separator>
                );
              }
              return (
                <RadixContextMenu.Item
                  key={entry.id}
                  disabled={entry.isDisabled}
                  onSelect={() => entry.onSelect?.()}
                  asChild
                >
                  <div className={menuStyles.item}>
                    <span className={menuStyles.itemLeft}>
                      {entry.icon ? <Icon name={entry.icon} size={14} /> : null}
                      <span>{entry.label}</span>
                    </span>
                    {entry.hasSubmenu ? (
                      <span className={menuStyles.shortcut}>▸</span>
                    ) : entry.shortcut ? (
                      <span className={menuStyles.shortcut}>{entry.shortcut}</span>
                    ) : null}
                  </div>
                </RadixContextMenu.Item>
              );
            })}
          </div>
        </RadixContextMenu.Content>
      </RadixContextMenu.Portal>
    </RadixContextMenu.Root>
  );
}

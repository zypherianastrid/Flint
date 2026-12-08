import { IconButton, Menu, Popover, Tabs, type TabItem } from '../../ui';
import type { DocumentTab } from '../../stores/editorStore';
import styles from './TabBar.module.css';

export interface TabBarProps {
  tabs: readonly DocumentTab[];
  activeTabId: string | null;
  onSelect: (id: string) => void;
  onRequestClose: (id: string) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onAddTab: () => void;
  onTogglePin: (id: string) => void;
  onCloseOthers: (id: string) => void;
  onCloseToRight: (id: string) => void;
  onCloseSaved: () => void;
}

/** Multi-tab strip with drag-reorder, pin, overflow selector, and tab lifecycle actions. */
export function TabBar({
  tabs,
  activeTabId,
  onSelect,
  onRequestClose,
  onReorder,
  onAddTab,
  onTogglePin,
  onCloseOthers,
  onCloseToRight,
  onCloseSaved,
}: TabBarProps) {
  const items: TabItem[] = tabs.map((t) => ({
    key: t.id,
    title: t.title,
    isDirty: t.isDirty,
    isPinned: t.isPinned,
  }));

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? null;

  return (
    <div className={styles.root}>
      <div className={styles.tabsWrap}>
        <Tabs
          items={items}
          activeKey={activeTabId ?? ''}
          onSelect={onSelect}
          onClose={onRequestClose}
          onReorder={onReorder}
          onAddTab={onAddTab}
        />
      </div>

      {tabs.length > 0 ? (
        <div className={styles.actions}>
          <Popover
            placement="bottom-end"
            trigger={<IconButton icon="more" size="sm" label="Tab overflow and actions" />}
            content={
              <Menu
                ariaLabel="Tab actions"
                items={[
                  ...tabs.map((t) => ({
                    id: `jump-${t.id}`,
                    label: t.isDirty ? `${t.title} ●` : t.title,
                    onSelect: () => onSelect(t.id),
                  })),
                  { id: 'sep-tabs', type: 'separator' as const },
                  ...(activeTab
                    ? [
                        {
                          id: 'pin-active',
                          label: activeTab.isPinned ? 'Unpin Tab' : 'Pin Tab',
                          onSelect: () => onTogglePin(activeTab.id),
                        },
                        {
                          id: 'close-others',
                          label: 'Close Others',
                          onSelect: () => onCloseOthers(activeTab.id),
                        },
                        {
                          id: 'close-right',
                          label: 'Close to Right',
                          onSelect: () => onCloseToRight(activeTab.id),
                        },
                      ]
                    : []),
                  {
                    id: 'close-saved',
                    label: 'Close Saved',
                    onSelect: onCloseSaved,
                  },
                ]}
              />
            }
          />
          <span className={styles.tabCount} aria-label={`${tabs.length} open tab(s)`}>
            {tabs.length}
          </span>
        </div>
      ) : null}
    </div>
  );
}

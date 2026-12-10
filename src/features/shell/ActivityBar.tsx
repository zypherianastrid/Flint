import { Icon, Tooltip, type IconName } from '../../ui';
import styles from './AppShell.module.css';

export type RailMode = 'explorer' | 'search' | 'diff' | 'extensions' | 'hex';

export interface ActivityBarProps {
  railMode: RailMode;
  sidebarVisible: boolean;
  settingsOpen: boolean;
  diffActive: boolean;
  hexActive: boolean;
  resolvedTheme: 'dark' | 'light';
  onToggleExplorer: () => void;
  onSelectSearch: () => void;
  onOpenDiff: () => void;
  onOpenExtensions: () => void;
  onToggleHex: () => void;
  onToggleTheme: () => void;
  onToggleSettings: () => void;
}

interface RailItemDef {
  id: string;
  label: string;
  shortcut?: string;
  icon: IconName;
  isCurrent: boolean;
  onActivate: () => void;
}

export function ActivityBar({
  railMode,
  sidebarVisible,
  settingsOpen,
  diffActive,
  hexActive,
  resolvedTheme,
  onToggleExplorer,
  onSelectSearch,
  onOpenDiff,
  onOpenExtensions,
  onToggleHex,
  onToggleTheme,
  onToggleSettings,
}: ActivityBarProps) {
  const topItems: RailItemDef[] = [
    {
      id: 'explorer',
      label: 'Explorer',
      icon: 'folder-open',
      isCurrent: !settingsOpen && railMode === 'explorer' && sidebarVisible,
      onActivate: onToggleExplorer,
    },
    {
      id: 'search',
      label: 'Ripgrep Search',
      shortcut: 'Ctrl Shift F',
      icon: 'search',
      isCurrent: !settingsOpen && railMode === 'search',
      onActivate: onSelectSearch,
    },
    {
      id: 'diff',
      label: 'Diff Viewer',
      icon: 'diff',
      isCurrent: !settingsOpen && diffActive,
      onActivate: onOpenDiff,
    },
    {
      id: 'extensions',
      label: 'Extensions',
      shortcut: 'Ctrl Shift X',
      icon: 'extension',
      isCurrent: !settingsOpen && railMode === 'extensions',
      onActivate: onOpenExtensions,
    },
    {
      id: 'hex',
      label: 'Hex Inspector',
      icon: 'cpu',
      isCurrent: !settingsOpen && hexActive,
      onActivate: onToggleHex,
    },
  ];

  return (
    <nav className={styles.activityRail} aria-label="Activity bar">
      {topItems.map((item) => (
        <Tooltip key={item.id} content={item.label} shortcut={item.shortcut} placement="right">
          <div
            role="button"
            tabIndex={0}
            aria-label={item.label}
            aria-current={item.isCurrent ? 'page' : undefined}
            className={`${styles.railBtn} ${item.isCurrent ? styles.railBtnActive : ''}`}
            onClick={item.onActivate}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                item.onActivate();
              }
            }}
          >
            <Icon name={item.icon} size={18} />
          </div>
        </Tooltip>
      ))}

      <div className={styles.railSpacer} />

      <Tooltip content="Toggle Light / Dark theme" placement="right">
        <div
          role="button"
          tabIndex={0}
          aria-label="Toggle Light or Dark theme"
          className={styles.railBtn}
          onClick={onToggleTheme}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggleTheme();
            }
          }}
        >
          <Icon name={resolvedTheme === 'dark' ? 'sun' : 'moon'} size={17} />
        </div>
      </Tooltip>

      <Tooltip content="Settings" shortcut="Ctrl ," placement="right">
        <div
          role="button"
          tabIndex={0}
          aria-label="Open Settings"
          aria-current={settingsOpen ? 'page' : undefined}
          className={`${styles.railBtn} ${settingsOpen ? styles.railBtnActive : ''}`}
          onClick={onToggleSettings}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggleSettings();
            }
          }}
        >
          <Icon name="settings" size={18} />
        </div>
      </Tooltip>
    </nav>
  );
}

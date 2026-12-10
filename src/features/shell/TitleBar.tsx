import { useMemo } from 'react';
import {
  BrandLogo,
  Icon,
  IconButton,
  Kbd,
  Menu,
  MenuBar,
  Popover,
  Tooltip,
  type MenuBarMenu,
  type MenuEntry,
} from '../../ui';
import styles from './AppShell.module.css';

export interface TitleBarProps {
  resolvedTheme: 'dark' | 'light';
  workspaceLabel: string;
  activeTabAvailable: boolean;
  terminalOpen: boolean;
  splitActive: boolean;
  settingsOpen: boolean;
  sidebarVisible: boolean;
  markdownPreviewOpen: boolean;
  hexOpen: boolean;
  shortcutFor: (cmdId: string) => string | undefined;
  onNewFile: () => void;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onCloseTab: () => void;
  onExportHtml: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onFindInBuffer: () => void;
  onFindInFiles: () => void;
  onToggleSidebar: () => void;
  onToggleSplit: () => void;
  onToggleMarkdownPreview: () => void;
  onToggleHex: () => void;
  onCompareSaved: () => void;
  onOpenExtensions: () => void;
  onToggleTerminal: () => void;
  onToggleProblems: () => void;
  onOpenQuickOpen: () => void;
  onOpenCommandPalette: () => void;
  onOpenSettings: (section?: 'appearance' | 'keybindings' | 'plugins') => void;
  onToggleTheme: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onCloseWindow: () => void;
}

export function TitleBar(props: TitleBarProps) {
  const {
    resolvedTheme,
    workspaceLabel,
    activeTabAvailable,
    terminalOpen,
    splitActive,
    settingsOpen,
    sidebarVisible,
    markdownPreviewOpen,
    hexOpen,
    shortcutFor,
  } = props;

  const menus: MenuBarMenu[] = useMemo(
    () => [
      {
        id: 'file',
        label: 'File',
        items: [
          { id: 'f-new', label: 'New File', shortcut: shortcutFor('file.new') ?? 'Ctrl N', icon: 'file-plus', onSelect: props.onNewFile },
          { id: 'f-open', label: 'Open File…', shortcut: shortcutFor('file.open') ?? 'Ctrl O', icon: 'folder-open', onSelect: props.onOpenFile },
          { id: 'f-folder', label: 'Open Folder…', icon: 'folder', onSelect: props.onOpenFolder },
          { id: 'f-sep1', type: 'separator' },
          { id: 'f-save', label: 'Save', shortcut: shortcutFor('file.save') ?? 'Ctrl S', icon: 'save', isDisabled: !activeTabAvailable, onSelect: props.onSave },
          { id: 'f-saveas', label: 'Save As…', shortcut: shortcutFor('file.saveAs') ?? 'Ctrl Shift S', isDisabled: !activeTabAvailable, onSelect: props.onSaveAs },
          { id: 'f-export', label: 'Export HTML…', isDisabled: !activeTabAvailable, onSelect: props.onExportHtml },
          { id: 'f-sep2', type: 'separator' },
          { id: 'f-close', label: 'Close Tab', shortcut: shortcutFor('file.closeTab') ?? 'Ctrl W', isDisabled: !activeTabAvailable, onSelect: props.onCloseTab },
        ],
      },
      {
        id: 'edit',
        label: 'Edit',
        items: [
          { id: 'e-undo', label: 'Undo', shortcut: 'Ctrl Z', isDisabled: !activeTabAvailable, onSelect: props.onUndo },
          { id: 'e-redo', label: 'Redo', shortcut: 'Ctrl Y', isDisabled: !activeTabAvailable, onSelect: props.onRedo },
          { id: 'e-sep1', type: 'separator' },
          { id: 'e-find', label: 'Find in File…', shortcut: 'Ctrl F', icon: 'search', isDisabled: !activeTabAvailable, onSelect: props.onFindInBuffer },
          { id: 'e-find-files', label: 'Find in Files…', shortcut: 'Ctrl Shift F', icon: 'search', onSelect: props.onFindInFiles },
        ],
      },
      {
        id: 'view',
        label: 'View',
        items: [
          { id: 'v-palette', label: 'Command Palette…', shortcut: 'Ctrl Shift P', icon: 'command', onSelect: props.onOpenCommandPalette },
          { id: 'v-quick', label: 'Quick Open…', shortcut: 'Ctrl P', icon: 'search', onSelect: props.onOpenQuickOpen },
          { id: 'v-sep1', type: 'separator' },
          { id: 'v-sidebar', label: sidebarVisible ? 'Hide Explorer Sidebar' : 'Show Explorer Sidebar', shortcut: 'Ctrl B', onSelect: props.onToggleSidebar },
          { id: 'v-split', label: splitActive ? 'Close Split Editor' : 'Split Editor Right', shortcut: 'Ctrl \\', isDisabled: !activeTabAvailable, onSelect: props.onToggleSplit },
          { id: 'v-md', label: markdownPreviewOpen ? 'Close Markdown Preview' : 'Markdown Preview', shortcut: 'Ctrl Shift V', isDisabled: !activeTabAvailable, onSelect: props.onToggleMarkdownPreview },
          { id: 'v-theme', label: resolvedTheme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme', icon: resolvedTheme === 'dark' ? 'sun' : 'moon', onSelect: props.onToggleTheme },
        ],
      },
      {
        id: 'tools',
        label: 'Tools',
        items: [
          { id: 't-term', label: terminalOpen ? 'Hide Terminal' : 'Show Terminal', shortcut: 'Ctrl `', icon: 'terminal', onSelect: props.onToggleTerminal },
          { id: 't-problems', label: 'Problems Panel', icon: 'alert', onSelect: props.onToggleProblems },
          { id: 't-hex', label: hexOpen ? 'Close Hex Inspector' : 'Open Hex Inspector', icon: 'cpu', isDisabled: !activeTabAvailable, onSelect: props.onToggleHex },
          { id: 't-diff', label: 'Compare Active File…', icon: 'diff', isDisabled: !activeTabAvailable, onSelect: props.onCompareSaved },
          { id: 't-sep1', type: 'separator' },
          { id: 't-ext', label: 'Extension Store', shortcut: 'Ctrl Shift X', icon: 'extension', onSelect: props.onOpenExtensions },
          { id: 't-lsp', label: 'Language Servers (LSP)', icon: 'braces', onSelect: () => props.onOpenSettings('plugins') },
        ],
      },
      {
        id: 'help',
        label: 'Help',
        items: [
          { id: 'h-keys', label: 'Keyboard Shortcuts', shortcut: shortcutFor('settings.openKeybindings'), icon: 'keyboard', onSelect: () => props.onOpenSettings('keybindings') },
          { id: 'h-settings', label: 'Settings…', shortcut: 'Ctrl ,', icon: 'settings', onSelect: () => props.onOpenSettings('appearance') },
        ],
      },
    ],
    [
      shortcutFor,
      activeTabAvailable,
      sidebarVisible,
      splitActive,
      markdownPreviewOpen,
      resolvedTheme,
      terminalOpen,
      hexOpen,
      props,
    ],
  );

  const overflowMenuItems: MenuEntry[] = useMemo(
    () => [
      { id: 'new', label: 'New File', shortcut: 'Ctrl N', icon: 'file-plus', onSelect: props.onNewFile },
      { id: 'open', label: 'Open File…', shortcut: 'Ctrl O', icon: 'folder-open', onSelect: props.onOpenFile },
      { id: 'open-folder', label: 'Open Folder…', icon: 'folder', onSelect: props.onOpenFolder },
      { id: 'save', label: 'Save', shortcut: 'Ctrl S', icon: 'save', isDisabled: !activeTabAvailable, onSelect: props.onSave },
      { id: 'save-as', label: 'Save As…', shortcut: 'Ctrl Shift S', isDisabled: !activeTabAvailable, onSelect: props.onSaveAs },
      { id: 'sep-m1', type: 'separator' },
      { id: 'find-files', label: 'Find in Files…', shortcut: 'Ctrl Shift F', icon: 'search', onSelect: props.onFindInFiles },
      { id: 'md-preview', label: 'Markdown Preview', shortcut: 'Ctrl Shift V', icon: 'eye', isDisabled: !activeTabAvailable, onSelect: props.onToggleMarkdownPreview },
      { id: 'hex-view', label: 'Hex Inspector', icon: 'cpu', isDisabled: !activeTabAvailable, onSelect: props.onToggleHex },
      { id: 'compare-saved', label: 'Compare with Saved', icon: 'diff', isDisabled: !activeTabAvailable, onSelect: props.onCompareSaved },
      { id: 'ext-store', label: 'Extension Store', icon: 'extension', onSelect: props.onOpenExtensions },
      { id: 'sep-m2', type: 'separator' },
      { id: 'export-html', label: 'Export HTML…', isDisabled: !activeTabAvailable, onSelect: props.onExportHtml },
      { id: 'shortcuts', label: 'Keyboard Shortcuts', shortcut: shortcutFor('settings.openKeybindings'), icon: 'keyboard', onSelect: () => props.onOpenSettings('keybindings') },
      { id: 'settings', label: 'Settings…', shortcut: 'Ctrl ,', icon: 'settings', onSelect: () => props.onOpenSettings('appearance') },
    ],
    [activeTabAvailable, shortcutFor, props],
  );

  return (
    <header className={styles.titlebar} data-tauri-drag-region="deep">
      <div className={styles.brandGroup} data-tauri-drag-region="deep">
        <div className={styles.logo} data-tauri-drag-region="deep" aria-hidden="true">
          <BrandLogo size={18} variant={resolvedTheme === 'dark' ? 'dark' : 'light'} />
        </div>
        <span className={styles.titleWordmark} data-tauri-drag-region="deep">
          Flint
        </span>
        <div className={styles.titleMenuWrap} data-tauri-drag-region="false">
          <MenuBar menus={menus} />
        </div>
        <span className={styles.titleBrandSep} aria-hidden="true" />
        <span className={styles.titleWorkspaceTag} data-tauri-drag-region="deep">
          {workspaceLabel}
        </span>
      </div>

      <div
        role="button"
        tabIndex={0}
        aria-label="Quick open"
        data-tauri-drag-region="false"
        className={styles.quickOpenTrigger}
        onClick={props.onOpenQuickOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            props.onOpenQuickOpen();
          }
        }}
      >
        <span className={styles.quickOpenLeft}>
          <Icon name="search" size={13} />
          <span>Quick open</span>
        </span>
        <Kbd size="sm">Ctrl P</Kbd>
      </div>

      <div className={styles.titleRightCluster} data-tauri-drag-region="false">
        <Popover
          placement="bottom-end"
          trigger={<IconButton icon="more" label="Workspace menu" />}
          content={<Menu ariaLabel="Workspace actions" items={overflowMenuItems} />}
        />
        <Tooltip content="Command Palette" shortcut="Ctrl Shift P">
          <IconButton icon="command" label="Command Palette" onPress={props.onOpenCommandPalette} />
        </Tooltip>
        <Tooltip content="Toggle Terminal" shortcut="Ctrl `">
          <IconButton icon="terminal" label="Toggle Terminal" isActive={terminalOpen} onPress={props.onToggleTerminal} />
        </Tooltip>
        <Tooltip content="Split Editor Right" shortcut="Ctrl \">
          <IconButton
            icon="split-right"
            label="Split Editor Right"
            isDisabled={!activeTabAvailable}
            isActive={splitActive}
            onPress={props.onToggleSplit}
          />
        </Tooltip>
        <Tooltip content="Settings" shortcut="Ctrl ,">
          <IconButton
            icon="settings"
            label="Settings"
            isActive={settingsOpen}
            onPress={() => props.onOpenSettings('appearance')}
          />
        </Tooltip>
        <span className={styles.titleDivider} aria-hidden="true" />
        <div className={styles.windowControls}>
          <IconButton icon="minimize" label="Minimize window" onPress={props.onMinimize} />
          <IconButton icon="maximize" label="Maximize window" onPress={props.onToggleMaximize} />
          <IconButton icon="close" label="Close window" tone="danger" onPress={props.onCloseWindow} />
        </div>
      </div>
    </header>
  );
}

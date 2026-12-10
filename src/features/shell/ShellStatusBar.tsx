import { useTranslation } from 'react-i18next';
import { Icon, Menu, Popover, StatusBar } from '../../ui';
import type { FileEncoding, LineEnding } from '../../core/ipc/bindings';
import type { DocumentTab } from '../../stores/editorStore';
import { getLanguageDisplayName, getPrimaryLanguages } from '../editor/languages';
import { formatBytes, ENCODING_OPTIONS } from '../editor/formatUtils';
import styles from './AppShell.module.css';

export interface ExtHostStatusBarItem {
  id: string;
  text: string;
  command?: string | null;
}

export interface ShellStatusBarProps {
  activeTab: DocumentTab | null;
  splitActive: boolean;
  gitBranch: string;
  problemCounts: { errors: number; warnings: number };
  extHostStatusItems: ExtHostStatusBarItem[];
  settingsOpen: boolean;
  extensionsOpen: boolean;
  hexOpen: boolean;
  diffLabel: string | null;
  terminalOpen: boolean;
  resolvedTheme: 'dark' | 'light';
  onToggleProblems: () => void;
  onExecuteExtCommand: (command: string) => void;
  onFormatJson: () => void;
  onFormatXml: () => void;
  onEmmetExpand: () => void;
  onEmmetWrap: () => void;
  onUppercase: () => void;
  onCamelCase: () => void;
  onBase64Encode: () => void;
  onTrimWhitespace: () => void;
  onChangeEncoding: (tabId: string, encoding: FileEncoding) => void;
  onChangeEol: (tabId: string, eol: LineEnding) => void;
  onToggleWordWrap: (tabId: string) => void;
  onChangeLanguage: (tabId: string, languageId: string) => void;
  onToggleTerminal: () => void;
  onToggleTheme: () => void;
}

export function ShellStatusBar({
  activeTab,
  splitActive,
  gitBranch,
  problemCounts,
  extHostStatusItems,
  settingsOpen,
  extensionsOpen,
  hexOpen,
  diffLabel,
  terminalOpen,
  resolvedTheme,
  onToggleProblems,
  onExecuteExtCommand,
  onFormatJson,
  onFormatXml,
  onEmmetExpand,
  onEmmetWrap,
  onUppercase,
  onCamelCase,
  onBase64Encode,
  onTrimWhitespace,
  onChangeEncoding,
  onChangeEol,
  onToggleWordWrap,
  onChangeLanguage,
  onToggleTerminal,
  onToggleTheme,
}: ShellStatusBarProps) {
  const { t } = useTranslation();
  const isCodeSurface = Boolean(
    activeTab && !settingsOpen && !extensionsOpen && !hexOpen && !diffLabel && !activeTab.isBinary,
  );

  const contextModeText = settingsOpen
    ? 'Settings'
    : extensionsOpen
      ? 'Extension Store'
      : hexOpen && activeTab
        ? `Hex Inspector · ${activeTab.title} · ${formatBytes(activeTab.sizeBytes)}`
        : diffLabel
          ? diffLabel
          : activeTab?.isBinary
            ? `Binary Guard · ${activeTab.title}`
            : t('statusBar.pressPalette');

  const leftContent = (
    <span className={styles.statusLeft}>
      <span
        className={`${styles.statusDot} ${isCodeSurface && activeTab?.isDirty ? styles.statusDotDirty : ''}`}
        aria-hidden="true"
      />
      <Icon name="git-branch" size={13} style={{ color: 'var(--mu)' }} />
      <span>
        {isCodeSurface && activeTab
          ? `${splitActive ? t('statusBar.splitView') : ''}${gitBranch}${activeTab.isDirty ? '*' : ''} · ${
              activeTab.isHugeFile
                ? t('statusBar.hugeReadOnly')
                : activeTab.isDirty
                  ? t('statusBar.unsaved')
                  : t('statusBar.saved')
            } · ${formatBytes(activeTab.sizeBytes)}`
          : gitBranch}
      </span>
      <span
        role="button"
        tabIndex={0}
        className={styles.statusBtn}
        aria-label="Toggle Problems panel"
        onClick={onToggleProblems}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleProblems();
          }
        }}
      >
        {problemCounts.errors} errors · {problemCounts.warnings} warnings
      </span>
      {extHostStatusItems.map((item) => (
        <span
          key={item.id}
          role="button"
          tabIndex={0}
          className={styles.statusBtn}
          onClick={() => {
            if (item.command) onExecuteExtCommand(item.command);
          }}
        >
          {item.text}
        </span>
      ))}
    </span>
  );

  const rightContent =
    isCodeSurface && activeTab ? (
      <div className={styles.statusRight}>
        <span>
          Ln {activeTab.cursorLine}, Col {activeTab.cursorCol}
          {activeTab.selectionChars > 0 ? ` (${activeTab.selectionChars} sel)` : ''}
          {activeTab.selectionCount > 1 ? ` · ${activeTab.selectionCount} cursors` : ''}
        </span>
        <span className={styles.statusHideNarrow}>
          {activeTab.useSpaces ? 'Spaces' : 'Tabs'}: {activeTab.indentSize}
        </span>
        <Popover
          placement="top"
          trigger={
            <span role="button" tabIndex={0} className={styles.statusBtn} data-testid="quick-actions-btn">
              <span>{t('statusBar.quickActions')}</span>
              <Icon name="chevron-down" size={12} />
            </span>
          }
          content={
            <Menu
              ariaLabel="Quick Actions"
              items={[
                { id: 'qa-json', label: 'Format JSON', onSelect: onFormatJson },
                { id: 'qa-xml', label: 'Format XML / HTML', onSelect: onFormatXml },
                { id: 'qa-emmet', label: 'Emmet: Expand Abbreviation', shortcut: 'Ctrl E', onSelect: onEmmetExpand },
                { id: 'qa-wrap', label: 'Emmet: Wrap with Abbreviation…', onSelect: onEmmetWrap },
                { id: 'qa-sep', type: 'separator' },
                { id: 'qa-upper', label: 'UPPERCASE', onSelect: onUppercase },
                { id: 'qa-camel', label: 'camelCase', onSelect: onCamelCase },
                { id: 'qa-b64', label: 'Base64 Encode', onSelect: onBase64Encode },
                { id: 'qa-trim', label: 'Trim Trailing Whitespace', onSelect: onTrimWhitespace },
              ]}
            />
          }
        />
        <Popover
          placement="top"
          trigger={
            <span role="button" tabIndex={0} className={styles.statusBtn}>
              {ENCODING_OPTIONS.find((e) => e.id === activeTab.encoding)?.label ?? activeTab.encoding}
            </span>
          }
          content={
            <Menu
              ariaLabel="Encoding"
              items={ENCODING_OPTIONS.map((opt) => ({
                id: opt.id,
                label: opt.label,
                onSelect: () => onChangeEncoding(activeTab.id, opt.id),
              }))}
            />
          }
        />
        <Popover
          placement="top"
          trigger={
            <span role="button" tabIndex={0} className={`${styles.statusBtn} ${styles.statusHideNarrow}`}>
              {activeTab.eol}
            </span>
          }
          content={
            <Menu
              ariaLabel="Line Ending"
              items={(['LF', 'CRLF', 'CR'] as const).map((eol) => ({
                id: eol,
                label: eol,
                onSelect: () => onChangeEol(activeTab.id, eol),
              }))}
            />
          }
        />
        <span
          role="button"
          tabIndex={0}
          className={`${styles.statusBtn} ${styles.statusHideNarrow}`}
          onClick={() => onToggleWordWrap(activeTab.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggleWordWrap(activeTab.id);
            }
          }}
        >
          {activeTab.wordWrap ? t('statusBar.wrapOn') : t('statusBar.wrapOff')}
        </span>
        <Popover
          placement="top-end"
          trigger={
            <span role="button" tabIndex={0} className={styles.statusBtn}>
              {getLanguageDisplayName(activeTab.language)}
            </span>
          }
          content={
            <Menu
              ariaLabel="Language"
              items={getPrimaryLanguages().map((lang) => ({
                id: lang.id,
                label: lang.label,
                onSelect: () => onChangeLanguage(activeTab.id, lang.id),
              }))}
            />
          }
        />
        <span className={styles.statusHideNarrow}>{activeTab.zoomPct}%</span>
      </div>
    ) : (
      <div className={styles.statusRight}>
        <span>{contextModeText}</span>
        <span
          role="button"
          tabIndex={0}
          className={styles.statusBtn}
          aria-label="Toggle bottom terminal panel"
          onClick={onToggleTerminal}
        >
          {terminalOpen ? 'Terminal ●' : 'Terminal'}
        </span>
        <span
          role="button"
          tabIndex={0}
          className={styles.statusBtn}
          aria-label="Toggle theme"
          onClick={onToggleTheme}
        >
          {resolvedTheme === 'dark' ? 'Dark' : 'Light'}
        </span>
      </div>
    );

  return <StatusBar left={leftContent} right={rightContent} />;
}

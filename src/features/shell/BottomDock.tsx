import { lazy, Suspense } from 'react';
import { Icon, IconButton, Spinner } from '../../ui';
import type { LspDiagnostic } from '../../core/ipc/bindings';
import styles from './AppShell.module.css';

const TerminalPanel = lazy(() =>
  import('../terminal/TerminalPanel').then((m) => ({ default: m.TerminalPanel })),
);
const SearchResultsPanel = lazy(() =>
  import('../search/SearchResultsPanel').then((m) => ({ default: m.SearchResultsPanel })),
);

export type BottomTabKind = 'terminal' | 'search' | 'output' | 'problems';

export interface BottomDockProps {
  activeBottomTab: BottomTabKind;
  onSelectTab: (tab: BottomTabKind) => void;
  onCloseAll: () => void;
  onCloseTerminal: () => void;
  onCloseSearch: () => void;
  showSearchTab: boolean;
  searchHitCount: number;
  terminalShell: string;
  terminalFontSize: number;
  workspaceRoot: string | null;
  activeDiagnostics: LspDiagnostic[];
  logs: string[];
  isReplacing: boolean;
  onRunSearch: () => void;
  onOpenConfirmReplace: () => void;
  onCancelSearch: () => void;
  onJumpToHit: (filePath: string, line: number, column: number) => void;
  onGotoLine: (line: number, column: number) => void;
}

export function BottomDock({
  activeBottomTab,
  onSelectTab,
  onCloseAll,
  onCloseTerminal,
  onCloseSearch,
  showSearchTab,
  searchHitCount,
  terminalShell,
  terminalFontSize,
  workspaceRoot,
  activeDiagnostics,
  logs,
  isReplacing,
  onRunSearch,
  onOpenConfirmReplace,
  onCancelSearch,
  onJumpToHit,
  onGotoLine,
}: BottomDockProps) {
  const shellLabel =
    terminalShell === 'auto'
      ? 'Shell'
      : terminalShell.replace(/\.exe$/i, '');

  return (
    <div className={styles.bottomDock} data-testid="bottom-integrated-dock">
      <div className={styles.bottomDockHeader}>
        <div className={styles.bottomDockTabs} role="tablist" aria-label="Bottom panel views">
          <div
            role="tab"
            tabIndex={0}
            aria-selected={activeBottomTab === 'terminal'}
            className={`${styles.bottomDockTab} ${
              activeBottomTab === 'terminal' ? styles.bottomDockTabActive : ''
            }`}
            onClick={() => onSelectTab('terminal')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectTab('terminal');
              }
            }}
          >
            <Icon name="terminal" size={13} />
            <span>Terminal ({shellLabel})</span>
          </div>

          <div
            role="tab"
            tabIndex={0}
            aria-selected={activeBottomTab === 'problems'}
            className={`${styles.bottomDockTab} ${
              activeBottomTab === 'problems' ? styles.bottomDockTabActive : ''
            }`}
            onClick={() => onSelectTab('problems')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectTab('problems');
              }
            }}
          >
            <Icon name="alert" size={13} />
            <span>Problems ({activeDiagnostics.length})</span>
          </div>

          {showSearchTab ? (
            <div
              role="tab"
              tabIndex={0}
              aria-selected={activeBottomTab === 'search'}
              className={`${styles.bottomDockTab} ${
                activeBottomTab === 'search' ? styles.bottomDockTabActive : ''
              }`}
              onClick={() => onSelectTab('search')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTab('search');
                }
              }}
            >
              <Icon name="search" size={13} />
              <span>Results ({searchHitCount})</span>
            </div>
          ) : null}

          <div
            role="tab"
            tabIndex={0}
            aria-selected={activeBottomTab === 'output'}
            className={`${styles.bottomDockTab} ${
              activeBottomTab === 'output' ? styles.bottomDockTabActive : ''
            }`}
            onClick={() => onSelectTab('output')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectTab('output');
              }
            }}
          >
            <Icon name="braces" size={13} />
            <span>Output</span>
          </div>
        </div>
        <IconButton icon="close" size="sm" label="Close bottom panel" onPress={onCloseAll} />
      </div>

      <div className={styles.bottomDockBody}>
        {activeBottomTab === 'search' ? (
          <Suspense fallback={<div className={styles.suspenseFallback}><Spinner /></div>}>
            <SearchResultsPanel
              onRunSearch={onRunSearch}
              onRunReplaceAll={onOpenConfirmReplace}
              onCancel={onCancelSearch}
              onJumpToHit={onJumpToHit}
              onClose={onCloseSearch}
              isReplacing={isReplacing}
            />
          </Suspense>
        ) : activeBottomTab === 'problems' ? (
          <div className={styles.outputLog} data-testid="problems-panel">
            {activeDiagnostics.length === 0 ? (
              <div>No problems detected in active buffer.</div>
            ) : (
              activeDiagnostics.map((diag, idx) => (
                <div
                  key={`${diag.start_line}:${diag.start_col}:${idx}`}
                  role="button"
                  tabIndex={0}
                  className={styles.ripgrepHitRow}
                  onClick={() => onGotoLine(diag.start_line + 1, diag.start_col + 1)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onGotoLine(diag.start_line + 1, diag.start_col + 1);
                    }
                  }}
                >
                  [{diag.severity}] Ln {diag.start_line + 1}:{diag.start_col + 1} · {diag.message} ({diag.source})
                </div>
              ))
            )}
          </div>
        ) : activeBottomTab === 'output' ? (
          <pre className={styles.outputLog}>{logs.join('\n')}</pre>
        ) : (
          <Suspense fallback={<div className={styles.suspenseFallback}><Spinner /></div>}>
            <TerminalPanel
              shell={terminalShell}
              cwd={workspaceRoot}
              fontSize={terminalFontSize}
              onClose={onCloseTerminal}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
}

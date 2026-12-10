import { useEffect, useRef, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  ContextMenu,
  FileIcon,
  IconButton,
  SearchField,
  TextField,
  Tree,
  type MenuEntry,
  type TreeNode,
} from '../../ui';
import { useSearchStore } from '../../stores/searchStore';
import { middleTruncatePath } from '../../core/text/pathUtils';
import styles from './AppShell.module.css';

export interface SidebarContainerProps {
  mode: 'explorer' | 'search';
  treeFilter: string;
  onTreeFilterChange: (value: string) => void;
  explorerNodes: TreeNode[];
  expandedTreeIds: string[];
  onExpandedTreeIdsChange: (ids: string[]) => void;
  selectedTreeId: string;
  onSelectTreeNode: (id: string) => void;
  treeContainerRef: Ref<HTMLDivElement>;
  treeHeight: number;
  explorerContextItems: MenuEntry[];
  hasActiveTab: boolean;
  onBackToExplorer: () => void;
  onRunSearch: (quiet?: boolean) => void;
  onOpenConfirmReplace: () => void;
  onJumpToHit: (filePath: string, line: number, column: number) => void;
  onNewFileModal: () => void;
  onNewFolderModal: () => void;
  onOpenFolder: () => void;
  onSaveActiveTab: () => void;
}

export function SidebarContainer({
  mode,
  treeFilter,
  onTreeFilterChange,
  explorerNodes,
  expandedTreeIds,
  onExpandedTreeIdsChange,
  selectedTreeId,
  onSelectTreeNode,
  treeContainerRef,
  treeHeight,
  explorerContextItems,
  hasActiveTab,
  onBackToExplorer,
  onRunSearch,
  onOpenConfirmReplace,
  onJumpToHit,
  onNewFileModal,
  onNewFolderModal,
  onOpenFolder,
  onSaveActiveTab,
}: SidebarContainerProps) {
  const { t } = useTranslation();
  const query = useSearchStore((s) => s.query);
  const replacement = useSearchStore((s) => s.replacement);
  const matchCase = useSearchStore((s) => s.matchCase);
  const wholeWord = useSearchStore((s) => s.wholeWord);
  const regex = useSearchStore((s) => s.regex);
  const isSearching = useSearchStore((s) => s.isSearching);
  const groups = useSearchStore((s) => s.groups);
  const setQuery = useSearchStore((s) => s.setQuery);
  const setReplacement = useSearchStore((s) => s.setReplacement);
  const toggleFlag = useSearchStore((s) => s.toggleFlag);

  const runSearchRef = useRef(onRunSearch);
  runSearchRef.current = onRunSearch;

  // Live 200ms debounced Ripgrep search while in Search sidebar.
  useEffect(() => {
    if (mode !== 'search') return;
    if (!query.trim()) return;
    const timer = window.setTimeout(() => {
      runSearchRef.current(true);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [mode, query, matchCase, wholeWord, regex]);

  if (mode === 'search') {
    const totalHits = groups.reduce((acc, g) => acc + g.hits.length, 0);
    return (
      <aside className={styles.ripgrepSidebar} aria-label="Ripgrep Search sidebar">
        <div className={styles.sidebarHeader}>
          <span className={styles.sidebarTitle}>Ripgrep search</span>
          <IconButton icon="close" size="sm" label="Back to Explorer" onPress={onBackToExplorer} />
        </div>
        <TextField
          label="Search pattern"
          placeholder="Find in workspace or open tabs…"
          value={query}
          onChange={setQuery}
          onEnter={() => onRunSearch(false)}
        />
        <TextField
          label="Replace text"
          placeholder="Replace with…"
          value={replacement}
          onChange={setReplacement}
        />
        <div className={styles.ripgrepFlags}>
          <div
            role="button"
            tabIndex={0}
            aria-pressed={matchCase}
            aria-label="Match case"
            className={`${styles.flagBtn} ${matchCase ? styles.flagBtnActive : ''}`}
            onClick={() => toggleFlag('matchCase')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleFlag('matchCase');
              }
            }}
          >
            Aa
          </div>
          <div
            role="button"
            tabIndex={0}
            aria-pressed={wholeWord}
            aria-label="Whole word"
            className={`${styles.flagBtn} ${wholeWord ? styles.flagBtnActive : ''}`}
            onClick={() => toggleFlag('wholeWord')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleFlag('wholeWord');
              }
            }}
          >
            \b
          </div>
          <div
            role="button"
            tabIndex={0}
            aria-pressed={regex}
            aria-label="Use regex"
            className={`${styles.flagBtn} ${regex ? styles.flagBtnActive : ''}`}
            onClick={() => toggleFlag('regex')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleFlag('regex');
              }
            }}
          >
            .*
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
            <Button size="sm" variant="primary" onPress={() => onRunSearch(false)}>
              Search
            </Button>
            <Button size="sm" isDisabled={!query.trim()} onPress={onOpenConfirmReplace}>
              Replace
            </Button>
          </div>
        </div>
        <div className={styles.ripgrepSummary}>
          {isSearching ? 'Searching…' : `${totalHits} matches in ${groups.length} files`}
        </div>
        <div className={styles.ripgrepHitsScroll}>
          {groups.map((grp) => (
            <div key={grp.filePath} className={styles.ripgrepGroup}>
              <div className={styles.ripgrepFileHeader}>
                <span className={styles.ripgrepFileName}>
                  <FileIcon filename={grp.filePath} size={13} />
                  <span>{middleTruncatePath(grp.filePath, 26)}</span>
                </span>
                <span>{grp.hits.length}</span>
              </div>
              {grp.hits.map((hit, idx) => (
                <div
                  key={`${grp.filePath}:${hit.line}:${hit.column}:${idx}`}
                  role="button"
                  tabIndex={0}
                  className={styles.ripgrepHitRow}
                  onClick={() => onJumpToHit(grp.filePath, hit.line, hit.column)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onJumpToHit(grp.filePath, hit.line, hit.column);
                    }
                  }}
                >
                  {hit.line}: {hit.line_text.trim()}
                </div>
              ))}
            </div>
          ))}
        </div>
      </aside>
    );
  }

  return (
    <aside className={styles.sidebar}>
      <div className={styles.sidebarHeader}>
        <span className={styles.sidebarTitle}>{t('explorer.title')}</span>
        <div className={styles.sidebarActions}>
          <IconButton icon="file-plus" size="sm" label={t('explorer.newFile')} onPress={onNewFileModal} />
          <IconButton icon="folder-plus" size="sm" label="New Folder" onPress={onNewFolderModal} />
          <IconButton icon="folder-open" size="sm" label={t('explorer.openFolder')} onPress={onOpenFolder} />
          <IconButton icon="save" size="sm" label="Save active file" isDisabled={!hasActiveTab} onPress={onSaveActiveTab} />
        </div>
      </div>
      <SearchField
        label={t('explorer.filterLabel')}
        placeholder={t('explorer.filterPlaceholder')}
        shortcutHint="Ctrl P"
        showIcon={false}
        value={treeFilter}
        onChange={onTreeFilterChange}
      />
      <ContextMenu items={explorerContextItems}>
        <div ref={treeContainerRef} className={styles.treeHost}>
          <Tree
            ariaLabel="Explorer"
            nodes={explorerNodes}
            expandedIds={expandedTreeIds}
            onExpandedChange={onExpandedTreeIdsChange}
            selectedId={selectedTreeId}
            onSelect={onSelectTreeNode}
            height={treeHeight}
          />
        </div>
      </ContextMenu>
    </aside>
  );
}

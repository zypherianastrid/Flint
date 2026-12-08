import React, { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Badge,
  Button,
  Checkbox,
  EmptyState,
  FileIcon,
  IconButton,
  ProgressBar,
  RadioGroup,
  ScrollArea,
  TextField,
  Tooltip,
} from '../../ui';
import { middleTruncatePath } from '../../core/text/pathUtils';
import { useSearchStore, type SearchScopeMode } from '../../stores/searchStore';
import styles from './SearchResultsPanel.module.css';

export interface SearchResultsPanelProps {
  onRunSearch: () => void;
  onRunReplaceAll: () => void;
  onCancel: () => void;
  onJumpToHit: (filePath: string, line: number, column: number, matchLen: number) => void;
  onClose: () => void;
  isReplacing?: boolean;
}

const PANEL_TABS = ['results', 'find_in_files', 'output'] as const;

function renderHighlightedLine(lineText: string, col1Based: number, matchLen: number) {
  const start = Math.max(0, col1Based - 1);
  const end = Math.min(lineText.length, start + Math.max(1, matchLen));
  const before = lineText.slice(0, start);
  const match = lineText.slice(start, end);
  const after = lineText.slice(end);
  return (
    <span>
      {before}
      <span className={styles.hit}>{match}</span>
      {after}
    </span>
  );
}

/** Bottom Search Results & Find/Replace in Files panel matching Main.dc.html. */
export function SearchResultsPanel({
  onRunSearch,
  onRunReplaceAll,
  onCancel,
  onJumpToHit,
  onClose,
  isReplacing = false,
}: SearchResultsPanelProps) {
  const { t } = useTranslation();
  const baseId = useId();
  const tabRefs = useRef<(HTMLDivElement | null)[]>([]);
  const {
    bottomTab,
    query,
    replacement,
    regex,
    matchCase,
    wholeWord,
    multiline,
    extendedEscapes,
    preserveCase,
    scope,
    folderPath,
    includeGlobs,
    excludeGlobs,
    isSearching,
    progress,
    summary,
    groups,
    setResultsPanelOpen,
    setQuery,
    setReplacement,
    toggleFlag,
    setScope,
    setFolderPath,
    setIncludeGlobs,
    setExcludeGlobs,
    toggleGroupCollapse,
    clearResults,
  } = useSearchStore();

  const totalShown = groups.reduce((acc, g) => acc + g.hits.length, 0);
  const totalMatches = summary?.total_matches ?? progress?.total_matches ?? totalShown;

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, idx: number) => {
    const tabId = PANEL_TABS[idx];
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setResultsPanelOpen(true, tabId);
      return;
    }
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % PANEL_TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + PANEL_TABS.length) % PANEL_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = PANEL_TABS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      setResultsPanelOpen(true, PANEL_TABS[nextIdx]);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <section className={styles.panel} aria-label={t('searchPanel.panelLabel')}>
      <div className={styles.tabBarHeader}>
        <div className={styles.tabBar} role="tablist" aria-label={t('searchPanel.viewsLabel')}>
        <div
          ref={(el) => {
            tabRefs.current[0] = el;
          }}
          id={`${baseId}-tab-results`}
          role="tab"
          tabIndex={bottomTab === 'results' ? 0 : -1}
          aria-selected={bottomTab === 'results'}
          aria-controls={`${baseId}-panel`}
          className={`${styles.tab} ${bottomTab === 'results' ? styles.tabActive : ''}`}
          onClick={() => setResultsPanelOpen(true, 'results')}
          onKeyDown={(e) => handleTabKeyDown(e, 0)}
        >
          <span>{t('searchPanel.resultsTab')}</span>
          <Badge>{totalMatches}</Badge>
        </div>
        <div
          ref={(el) => {
            tabRefs.current[1] = el;
          }}
          id={`${baseId}-tab-find_in_files`}
          role="tab"
          tabIndex={bottomTab === 'find_in_files' ? 0 : -1}
          aria-selected={bottomTab === 'find_in_files'}
          aria-controls={`${baseId}-panel`}
          className={`${styles.tab} ${bottomTab === 'find_in_files' ? styles.tabActive : ''}`}
          onClick={() => setResultsPanelOpen(true, 'find_in_files')}
          onKeyDown={(e) => handleTabKeyDown(e, 1)}
        >
          {t('searchPanel.findInFilesTab')}
        </div>
        <div
          ref={(el) => {
            tabRefs.current[2] = el;
          }}
          id={`${baseId}-tab-output`}
          role="tab"
          tabIndex={bottomTab === 'output' ? 0 : -1}
          aria-selected={bottomTab === 'output'}
          aria-controls={`${baseId}-panel`}
          className={`${styles.tab} ${bottomTab === 'output' ? styles.tabActive : ''}`}
          onClick={() => setResultsPanelOpen(true, 'output')}
          onKeyDown={(e) => handleTabKeyDown(e, 2)}
        >
          {t('searchPanel.outputTab')}
        </div>
        </div>

        <span className={styles.spacer} />

        {summary ? (
          <span className={styles.summary}>
            {query} · {summary.total_matches} matches in {summary.files_matched} files · {summary.elapsed_ms} ms
            {summary.cancelled ? ' (cancelled)' : ''}
          </span>
        ) : isSearching ? (
          <span className={styles.summary}>
            Searching… {progress?.files_scanned ?? 0} files · {progress?.total_matches ?? 0} matches
          </span>
        ) : null}

        {isSearching ? (
          <Button size="sm" variant="danger" onPress={onCancel}>
            {t('searchPanel.cancel')}
          </Button>
        ) : totalShown > 0 ? (
          <IconButton icon="trash" size="sm" label={t('searchPanel.clearResults')} onPress={clearResults} />
        ) : null}
        <IconButton icon="close" size="sm" label={t('searchPanel.closePanel')} onPress={onClose} />
      </div>

      {isSearching ? <ProgressBar isIndeterminate label="Searching workspace" /> : null}

      <ScrollArea className={styles.scrollArea}>
        <div
          id={`${baseId}-panel`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${bottomTab}`}
        >
          {bottomTab === 'results' ? (
            <div className={styles.resultsBody}>
              {groups.length === 0 ? (
                <EmptyState
                  icon="search"
                  compact
                  title={isSearching ? t('searchPanel.searchingTitle') : t('searchPanel.emptyTitle')}
                  description={
                    isSearching ? t('searchPanel.searchingDesc') : t('searchPanel.emptyDesc')
                  }
                  action={
                    !isSearching ? (
                      <Button size="sm" onPress={() => setResultsPanelOpen(true, 'find_in_files')}>
                        {t('searchPanel.openFindInFiles')}
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                groups.map((group) => (
                  <div key={group.filePath}>
                    <div
                      role="button"
                      tabIndex={0}
                      className={styles.fileHeader}
                      onClick={() => toggleGroupCollapse(group.filePath)}
                      onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleGroupCollapse(group.filePath);
                        }
                      }}
                    >
                      <span>{group.collapsed ? '▸' : '▾'}</span>
                      <FileIcon filename={group.displayName} size={14} />
                      <Tooltip content={group.filePath}>
                        <span>
                          {middleTruncatePath(group.displayName, 48)}{' '}
                          <span className={styles.hitCount}>({group.hits.length})</span>
                        </span>
                      </Tooltip>
                    </div>
                    {!group.collapsed
                      ? group.hits.map((hit, idx) => (
                          <div
                            key={`${hit.file_path}:${hit.line}:${hit.column}:${idx}`}
                            role="button"
                            tabIndex={0}
                            className={styles.hitRow}
                            onClick={() =>
                              onJumpToHit(hit.file_path, hit.line, hit.column, hit.match_len)
                            }
                            onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onJumpToHit(hit.file_path, hit.line, hit.column, hit.match_len);
                              }
                            }}
                          >
                            <span className={styles.hitLineNum}>{hit.line}</span>
                            {renderHighlightedLine(hit.line_text, hit.column, hit.match_len)}
                          </div>
                        ))
                      : null}
                  </div>
                ))
              )}
            </div>
          ) : bottomTab === 'find_in_files' ? (
            <div className={styles.findInFilesForm}>
              <TextField
                label={t('searchPanel.findLabel')}
                value={query}
                onChange={setQuery}
                onEnter={onRunSearch}
                placeholder={t('searchPanel.findPlaceholder')}
              />
              <TextField
                label={t('searchPanel.replaceLabel')}
                value={replacement}
                onChange={setReplacement}
                placeholder={t('searchPanel.replacePlaceholder')}
              />
              <RadioGroup
                label={t('searchPanel.scopeLabel')}
                showLabel
                variant="segmented"
                value={scope}
                onChange={(v) => setScope(v as SearchScopeMode)}
                options={[
                  { value: 'current_file', label: t('searchPanel.scopeFile') },
                  { value: 'open_tabs', label: t('searchPanel.scopeTabs') },
                  { value: 'folder', label: t('searchPanel.scopeFolder') },
                ]}
              />
              {scope === 'folder' ? (
                <>
                  <TextField
                    label={t('searchPanel.folderPath')}
                    value={folderPath}
                    onChange={setFolderPath}
                    placeholder="C:\path\to\workspace"
                  />
                  <TextField
                    label={t('searchPanel.includeGlobs')}
                    value={includeGlobs}
                    onChange={setIncludeGlobs}
                    placeholder="*.ts, *.rs"
                  />
                  <TextField
                    label={t('searchPanel.excludeGlobs')}
                    value={excludeGlobs}
                    onChange={setExcludeGlobs}
                    placeholder="dist/**, target/**"
                  />
                </>
              ) : null}
              <div className={styles.actionsRow}>
                <Checkbox label={t('searchPanel.matchCase')} isSelected={matchCase} onChange={() => toggleFlag('matchCase')} />
                <Checkbox label={t('searchPanel.regex')} isSelected={regex} onChange={() => toggleFlag('regex')} />
                <Checkbox label={t('searchPanel.wholeWord')} isSelected={wholeWord} onChange={() => toggleFlag('wholeWord')} />
                <Checkbox label={t('searchPanel.multiline')} isSelected={multiline} onChange={() => toggleFlag('multiline')} />
                <Checkbox label={t('searchPanel.escapes')} isSelected={extendedEscapes} onChange={() => toggleFlag('extendedEscapes')} />
                <Checkbox label={t('searchPanel.preserveCase')} isSelected={preserveCase} onChange={() => toggleFlag('preserveCase')} />
              </div>
              <div className={styles.actionsRow}>
                <Button variant="primary" onPress={onRunSearch} isDisabled={!query || isReplacing}>
                  {t('searchPanel.findAll')}
                </Button>
                <Button
                  variant="danger"
                  onPress={onRunReplaceAll}
                  isDisabled={!query}
                  isLoading={isReplacing}
                >
                  {t('searchPanel.replaceInFiles')}
                </Button>
              </div>
            </div>
          ) : (
            <div className={`${styles.resultsBody} ${styles.outputBody}`}>
              {summary
                ? `[search] scanned ${summary.files_scanned} files, found ${summary.total_matches} matches in ${summary.elapsed_ms} ms`
                : t('searchPanel.readyInfo')}
            </div>
          )}
        </div>
      </ScrollArea>
    </section>
  );
}

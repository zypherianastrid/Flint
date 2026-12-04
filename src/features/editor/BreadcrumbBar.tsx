import React from 'react';
import { Badge, Tooltip } from '../../ui';
import { getRelativePathSegments, middleTruncatePath } from '../../core/text/pathUtils';
import { isJsonLanguage, isMarkdownLanguage } from './languages';
import { isEmmetSupportedLanguage } from './emmet';
import type { SymbolCrumb } from './breadcrumbs';
import styles from './BreadcrumbBar.module.css';

export interface BreadcrumbBarProps {
  title: string;
  filePath: string | null;
  workspaceRoot: string | null;
  languageId: string;
  emmetEnabled: boolean;
  markdownPreviewOpen: boolean;
  symbols: readonly SymbolCrumb[];
  onJumpToLine: (line: number) => void;
  onToggleMarkdownPreview: () => void;
  onFormatJson: () => void;
  onExpandEmmet: () => void;
}

/** Slim breadcrumb path + active symbol outline header above CodeMirror ([QW-#3]). */
export function BreadcrumbBar({
  title,
  filePath,
  workspaceRoot,
  languageId,
  emmetEnabled,
  markdownPreviewOpen,
  symbols,
  onJumpToLine,
  onToggleMarkdownPreview,
  onFormatJson,
  onExpandEmmet,
}: BreadcrumbBarProps) {
  const pathSegments = filePath ? getRelativePathSegments(filePath, workspaceRoot) : [title];
  const displaySegments = pathSegments.length > 0 ? pathSegments : [title];
  const emmetReady = emmetEnabled && isEmmetSupportedLanguage(languageId);

  return (
    <nav className={styles.bar} aria-label="Document breadcrumbs" data-testid="breadcrumb-bar">
      <div className={styles.trail}>
        {displaySegments.map((seg, idx) => (
          <React.Fragment key={`${seg}-${idx}`}>
            {idx > 0 ? (
              <span className={styles.separator} aria-hidden="true">
                /
              </span>
            ) : null}
            {idx === displaySegments.length - 1 && filePath ? (
              <Tooltip content={filePath}>
                <span className={styles.segment}>{middleTruncatePath(seg, 32)}</span>
              </Tooltip>
            ) : (
              <span className={styles.segment}>{seg}</span>
            )}
          </React.Fragment>
        ))}

        {symbols.slice(-3).map((sym, idx) => (
          <React.Fragment key={`${sym.line}-${sym.label}-${idx}`}>
            <span className={styles.separator} aria-hidden="true">
              ›
            </span>
            <span
              role="button"
              tabIndex={0}
              className={`${styles.segment} ${styles.clickable}`}
              title={`Line ${sym.line}`}
              onClick={() => onJumpToLine(sym.line)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onJumpToLine(sym.line);
                }
              }}
            >
              {sym.label}
            </span>
          </React.Fragment>
        ))}
      </div>

      <div className={styles.actions}>
        {isMarkdownLanguage(languageId) ? (
          <div
            role="button"
            tabIndex={0}
            className={`${styles.pill} ${markdownPreviewOpen ? styles.pillActive : ''}`}
            onClick={onToggleMarkdownPreview}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onToggleMarkdownPreview();
              }
            }}
          >
            {markdownPreviewOpen ? 'Hide Preview' : 'Preview MD'}
          </div>
        ) : null}

        {isJsonLanguage(languageId) ? (
          <div
            role="button"
            tabIndex={0}
            className={styles.pill}
            onClick={onFormatJson}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onFormatJson();
              }
            }}
          >
            Format JSON
          </div>
        ) : null}

        {emmetReady ? (
          <Tooltip content="Expand Emmet abbreviation at cursor" shortcut="Ctrl E">
            <div
              role="button"
              tabIndex={0}
              onClick={onExpandEmmet}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onExpandEmmet();
                }
              }}
              style={{ cursor: 'pointer' }}
            >
              <Badge tone="accent">Emmet</Badge>
            </div>
          </Tooltip>
        ) : null}
      </div>
    </nav>
  );
}

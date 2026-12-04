import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { Badge, EmptyState, ScrollArea } from '../../ui';
import type { UndoEntry } from '../../stores/editorStore';
import styles from './UndoHistoryPanel.module.css';

export interface UndoHistoryPanelProps {
  entries: readonly UndoEntry[];
  activeIndex: number;
  onRestore: (index: number) => void;
}

/** Visual undo/redo timeline panel for the active buffer. */
export function UndoHistoryPanel({ entries, activeIndex, onRestore }: UndoHistoryPanelProps) {
  const { t } = useTranslation();

  return (
    <ScrollArea className={styles.root}>
      <div className={styles.container}>
        <div className={styles.heading}>{t('undoHistory.title')}</div>
        {entries.length === 0 ? (
          <EmptyState
            icon="info"
            compact
            title={t('undoHistory.emptyTitle')}
            description={t('undoHistory.emptyDesc')}
          />
        ) : (
          entries.map((entry, idx) => {
            const isCurrent = idx === activeIndex;
            return (
              <div
                key={entry.id}
                role="button"
                tabIndex={0}
                className={clsx(styles.entryRow, isCurrent && styles.entryRowCurrent)}
                onClick={() => onRestore(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onRestore(idx);
                  }
                }}
              >
                <span>{entry.label}</span>
                <Badge>{format(entry.timestamp, 'HH:mm:ss')}</Badge>
              </div>
            );
          })
        )}
      </div>
    </ScrollArea>
  );
}

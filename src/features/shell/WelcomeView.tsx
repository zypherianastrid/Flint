import { useTranslation } from 'react-i18next';
import { BrandLogo, Button, Kbd, Tooltip } from '../../ui';
import { middleTruncatePath } from '../../core/text/pathUtils';
import type { RecentFileEntry } from '../../stores/editorStore';
import styles from './WelcomeView.module.css';

export interface WelcomeViewProps {
  recentFiles: readonly RecentFileEntry[];
  onNewFile: () => void;
  onOpenFile: () => void;
  onOpenFolder?: () => void;
  onOpenRecent: (entry: RecentFileEntry) => void;
}

/** Minimalist empty-workspace screen matching Welcome.dc.html. */
export function WelcomeView({
  recentFiles,
  onNewFile,
  onOpenFile,
  onOpenFolder,
  onOpenRecent,
}: WelcomeViewProps) {
  const { t } = useTranslation();

  return (
    <div data-testid="welcome-view" className={styles.root}>
      <div className={styles.card}>
        <div className={styles.brandRow}>
          <BrandLogo size={44} decorative={false} label="NotepadPeak logo" />
          <div>
            <div className={styles.title}>NotepadPeak</div>
            <div className={styles.tagline}>{t('welcome.tagline')}</div>
          </div>
        </div>

        <Button
          variant="primary"
          fullWidth
          onPress={onNewFile}
          rightSlot={<span className={styles.shortcutHint}>Ctrl N</span>}
        >
          {t('welcome.newFile')}
        </Button>

        <Button
          fullWidth
          onPress={onOpenFile}
          rightSlot={<Kbd size="sm">Ctrl O</Kbd>}
        >
          {t('welcome.openFile')}
        </Button>

        {/* [OPTIMASI-#2] Wire Open Folder button to onOpenFolder instead of onOpenFile. */}
        <Button
          fullWidth
          onPress={onOpenFolder ?? onOpenFile}
          rightSlot={<Kbd size="sm">Ctrl K Ctrl O</Kbd>}
        >
          {t('welcome.openFolder')}
        </Button>

        <div className={styles.sectionLabel}>{t('welcome.recent')}</div>

        <div className={styles.recentList}>
          {recentFiles.map((item) => (
            <div
              key={item.path}
              role="button"
              tabIndex={0}
              className={styles.recentItem}
              onClick={() => onOpenRecent(item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenRecent(item);
                }
              }}
            >
              <span>{item.title}</span>
              <Tooltip content={item.folder || item.path}>
                <span className={styles.recentFolder}>
                  {middleTruncatePath(item.folder, 32)}
                </span>
              </Tooltip>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

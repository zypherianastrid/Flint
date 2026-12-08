import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { BrandLogo, Button, FileIcon, Icon, Kbd, Tooltip, type BrandLogoVariant, type ThemeId } from '../../ui';
import { useTheme } from '../../themes';
import { useSettingsStore } from '../../stores/settingsStore';
import { middleTruncatePath } from '../../core/text/pathUtils';
import type { RecentFileEntry } from '../../stores/editorStore';
import styles from './WelcomeView.module.css';

export interface WelcomeViewProps {
  recentFiles: readonly RecentFileEntry[];
  logoVariant?: BrandLogoVariant;
  onNewFile: () => void;
  onOpenFile: () => void;
  onOpenFolder?: () => void;
  onOpenRecent: (entry: RecentFileEntry) => void;
  onOpenExtensions?: () => void;
}

const POLARITY_CARDS: readonly {
  id: ThemeId;
  title: string;
  subtitle: string;
  previewClass: string;
}[] = [
  { id: 'dark', title: 'Graphite Dark', subtitle: '#141415', previewClass: 'previewDark' },
  { id: 'light', title: 'Graphite Light', subtitle: '#FAFAFA', previewClass: 'previewLight' },
  { id: 'amoled', title: 'AMOLED', subtitle: '#000000', previewClass: 'previewAmoled' },
];

/** Minimalist Graphite onboarding & empty-workspace screen matching flint_first_run_onboarding. */
export function WelcomeView({
  recentFiles,
  logoVariant = 'dark',
  onNewFile,
  onOpenFile,
  onOpenFolder,
  onOpenRecent,
  onOpenExtensions,
}: WelcomeViewProps) {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const updateSettings = useSettingsStore((s) => s.updateSettings);

  const handleSelectPolarity = (id: ThemeId) => {
    setTheme(id);
    updateSettings({ theme: id });
  };

  return (
    <div data-testid="welcome-view" className={styles.root}>
      <div className={styles.container}>
        <div className={styles.heroHeader}>
          <div className={styles.logoFrame}>
            <BrandLogo size={30} decorative={false} label="Flint logo" variant={logoVariant} />
          </div>
          <div className={styles.stackPill}>Tauri · CodeMirror 6 · Ripgrep</div>
          <h1 className={styles.title}>Welcome to Flint</h1>
          <p className={styles.tagline}>{t('welcome.tagline')}</p>
        </div>

        <section className={styles.polaritySection} aria-label="Workspace theme">
          <div className={styles.sectionLabel}>Workspace theme</div>
          <div className={styles.polarityGrid} role="radiogroup" aria-label="Theme polarity">
            {POLARITY_CARDS.map((card) => {
              const selected = theme === card.id;
              return (
                <div
                  key={card.id}
                  role="radio"
                  tabIndex={0}
                  aria-label={card.title}
                  aria-checked={selected}
                  className={clsx(styles.polarityCard, selected && styles.polarityCardSelected)}
                  onClick={() => handleSelectPolarity(card.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectPolarity(card.id);
                    }
                  }}
                >
                  <div className={clsx(styles.previewMock, styles[card.previewClass])}>
                    <div className={styles.previewRail} />
                    <div className={styles.previewBody}>
                      <span className={styles.previewBarWide} />
                      <span className={styles.previewBarMid} />
                      <span className={styles.previewBarEmber} />
                    </div>
                  </div>
                  <div className={styles.polarityMeta}>
                    <span className={styles.polarityTitle}>{card.title}</span>
                    <span className={styles.polarityHex}>{card.subtitle}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className={styles.actionsRow}>
          <Button
            variant="primary"
            leftIcon="file-plus"
            onPress={onNewFile}
            rightSlot={<Kbd size="sm" className={styles.primaryKbd}>Ctrl N</Kbd>}
          >
            {t('welcome.newFile')}
          </Button>

          <Button
            leftIcon="folder-open"
            onPress={onOpenFile}
            rightSlot={<Kbd size="sm">Ctrl O</Kbd>}
          >
            {t('welcome.openFile')}
          </Button>

          <Button
            leftIcon="folder"
            onPress={onOpenFolder ?? onOpenFile}
            rightSlot={<Kbd size="sm">Ctrl K Ctrl O</Kbd>}
          >
            {t('welcome.openFolder')}
          </Button>

          {onOpenExtensions ? (
            <Button leftIcon="extension" onPress={onOpenExtensions}>
              Extensions
            </Button>
          ) : null}
        </div>

        {recentFiles.length > 0 ? (
          <section className={styles.recentSection}>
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
                  <span className={styles.recentTitleGroup}>
                    <FileIcon filename={item.title} size={14} />
                    <span>{item.title}</span>
                  </span>
                  <Tooltip content={item.folder || item.path}>
                    <span className={styles.recentFolder}>
                      <Icon name="arrow-right" size={12} /> {middleTruncatePath(item.folder, 36)}
                    </span>
                  </Tooltip>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

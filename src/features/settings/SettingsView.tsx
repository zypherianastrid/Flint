import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import {
  ACCENT_SWATCHES,
  DEFAULT_SETTINGS,
  type LanguageCode,
} from '../../core/config';
import { COMMAND_REGISTRY } from '../../core/commands';
import { BUILTIN_PLUGINS } from '../../core/plugins';
import { fuzzyFilter } from '../../core/fuzzy';
import {
  formatKeyboardEventShortcut,
  formatShortcutDisplay,
  resolveEffectiveBindings,
} from '../../core/keybindings';
import { useTheme } from '../../themes';
import { useSettingsStore, type SettingsSectionId } from '../../stores/settingsStore';
import {
  AccentSwatchPicker,
  Badge,
  BrandLogo,
  Button,
  EmptyState,
  IconButton,
  Kbd,
  Modal,
  NumberField,
  RadioGroup,
  ScrollArea,
  SearchField,
  Select,
  Slider,
  Switch,
  TextField,
  type AnimationSpeed,
  type ThemeId,
} from '../../ui';
import styles from './SettingsView.module.css';

export interface SettingsViewProps {
  onOpenConfigFile: (kind: 'settings' | 'keybindings') => void;
  onClose?: () => void;
}

const SECTIONS: readonly { id: SettingsSectionId; labelKey: string }[] = [
  { id: 'appearance', labelKey: 'settings.sections.appearance' },
  { id: 'editor', labelKey: 'settings.sections.editor' },
  { id: 'keybindings', labelKey: 'settings.sections.keybindings' },
  { id: 'files', labelKey: 'settings.sections.files' },
  { id: 'search', labelKey: 'settings.sections.search' },
  { id: 'terminal', labelKey: 'settings.sections.terminal' },
  { id: 'plugins', labelKey: 'settings.sections.plugins' },
  { id: 'about', labelKey: 'settings.sections.about' },
];

/** Settings & Keybindings editor matching Settings.dc.html with zero native form controls. */
export function SettingsView({ onOpenConfigFile, onClose }: SettingsViewProps) {
  const { t } = useTranslation();
  const { setTheme, setAccent, setAnimationSpeed, setReduceAnimations } = useTheme();
  const {
    settings,
    keybindingOverrides,
    activeSection,
    settingsPath,
    keybindingsPath,
    setActiveSection,
    updateSettings,
    setKeybindingOverride,
    resetKeybinding,
    resetAllKeybindings,
    resetSettings,
  } = useSettingsStore();

  const [kbQuery, setKbQuery] = useState('');
  const [recordingCommandId, setRecordingCommandId] = useState<string | null>(null);
  const [pendingReset, setPendingReset] = useState<'settings' | 'keybindings' | null>(null);
  const recorderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (recordingCommandId) {
      recorderRef.current?.focus();
    }
  }, [recordingCommandId]);

  const effective = useMemo(
    () => resolveEffectiveBindings(COMMAND_REGISTRY, keybindingOverrides),
    [keybindingOverrides],
  );

  const filteredBindings = useMemo(() => {
    const q = kbQuery.trim();
    if (!q) return effective.bindings;
    return fuzzyFilter(effective.bindings, q, {
      keys: ['command.title', 'command.id', 'command.group', 'shortcut'],
    }).map((r) => r.item);
  }, [effective.bindings, kbQuery]);

  const handleThemeChange = (val: string) => {
    const next = val as ThemeId;
    setTheme(next);
    updateSettings({ theme: next });
  };

  const handleAccentChange = (hex: string) => {
    setAccent(hex);
    updateSettings({ accentColor: hex });
  };

  const handleAnimationSpeed = (val: string) => {
    const next = val as AnimationSpeed;
    setAnimationSpeed(next);
    updateSettings({ animationSpeed: next });
  };

  const handleReduceAnimations = (reduce: boolean) => {
    setReduceAnimations(reduce);
    updateSettings({ reduceAnimations: reduce });
  };

  const renderSection = () => {
    if (activeSection === 'appearance') {
      return (
        <>
          <div className={styles.settingRow}>
            <div>
              <div className={styles.settingLabel}>{t('settings.appearance.theme')}</div>
              <div className={styles.settingDesc}>{t('settings.appearance.themeDesc')}</div>
            </div>
            <RadioGroup
              label={t('settings.appearance.theme')}
              variant="segmented"
              value={settings.theme}
              onChange={handleThemeChange}
              options={[
                { value: 'dark', label: t('settings.appearance.themeDark') },
                { value: 'light', label: t('settings.appearance.themeLight') },
                { value: 'amoled', label: t('settings.appearance.themeAmoled') },
              ]}
            />
          </div>

          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.appearance.accentColor')}</div>
            <AccentSwatchPicker
              options={ACCENT_SWATCHES.map((hex) => ({ value: hex }))}
              value={settings.accentColor}
              onChange={handleAccentChange}
            />
          </div>

          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.appearance.fontSize')}</div>
            <Slider
              label={t('settings.appearance.fontSize')}
              min={10}
              max={28}
              value={settings.fontSize}
              unit="px"
              onChange={(fontSize) => updateSettings({ fontSize })}
            />
          </div>

          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.appearance.animationSpeed')}</div>
            <RadioGroup
              label={t('settings.appearance.animationSpeed')}
              variant="segmented"
              value={settings.animationSpeed}
              onChange={handleAnimationSpeed}
              options={[
                { value: 'off', label: t('settings.appearance.speedOff') },
                { value: 'reduced', label: t('settings.appearance.speedReduced') },
                { value: 'normal', label: t('settings.appearance.speedNormal') },
              ]}
            />
          </div>

          <div className={styles.settingRow}>
            <div>
              <div className={styles.settingLabel}>{t('settings.appearance.reduceAnimations')}</div>
              <div className={styles.settingDesc}>{t('settings.appearance.reduceAnimationsDesc')}</div>
            </div>
            <Switch
              ariaLabel={t('settings.appearance.reduceAnimations')}
              isSelected={settings.reduceAnimations}
              onChange={handleReduceAnimations}
            />
          </div>

          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.appearance.language')}</div>
            <Select
              label={t('settings.appearance.language')}
              value={settings.language}
              onChange={(lng) => updateSettings({ language: lng as LanguageCode })}
              options={[
                { value: 'en', label: 'English' },
                { value: 'id', label: 'Indonesia' },
              ]}
            />
          </div>
        </>
      );
    }

    if (activeSection === 'editor') {
      return (
        <>
          <div className={styles.settingRow}>
            <div>
              <div className={styles.settingLabel}>{t('settings.editor.fontFamily')}</div>
              <div className={styles.settingDesc}>{t('settings.editor.fontFamilyDesc')}</div>
            </div>
            <TextField
              label={t('settings.editor.fontFamily')}
              value={settings.fontFamily}
              onChange={(fontFamily) => updateSettings({ fontFamily })}
            />
          </div>
          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.editor.indentSize')}</div>
            <NumberField
              label={t('settings.editor.indentSize')}
              value={settings.indentSize}
              min={1}
              max={16}
              onChange={(indentSize) => updateSettings({ indentSize })}
            />
          </div>
          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.editor.insertSpaces')}</div>
            <Switch
              ariaLabel={t('settings.editor.insertSpaces')}
              isSelected={settings.useSpaces}
              onChange={(useSpaces) => updateSettings({ useSpaces })}
            />
          </div>
          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.editor.wordWrap')}</div>
            <Switch
              ariaLabel={t('settings.editor.wordWrap')}
              isSelected={settings.wordWrap}
              onChange={(wordWrap) => updateSettings({ wordWrap })}
            />
          </div>
          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.editor.showWhitespace')}</div>
            <Switch
              ariaLabel={t('settings.editor.showWhitespace')}
              isSelected={settings.showWhitespace}
              onChange={(showWhitespace) => updateSettings({ showWhitespace })}
            />
          </div>
          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.editor.showMinimap')}</div>
            <Switch
              ariaLabel={t('settings.editor.showMinimap')}
              isSelected={settings.showMinimap}
              onChange={(showMinimap) => updateSettings({ showMinimap })}
            />
          </div>
          <div className={styles.settingRow}>
            <div>
              <div className={styles.settingLabel}>{t('settings.editor.emmet')}</div>
              <div className={styles.settingDesc}>{t('settings.editor.emmetDesc')}</div>
            </div>
            <Switch
              ariaLabel={t('settings.editor.emmet')}
              isSelected={settings.emmetEnabled}
              onChange={(emmetEnabled) => updateSettings({ emmetEnabled })}
            />
          </div>
        </>
      );
    }

    if (activeSection === 'keybindings') {
      return (
        <>
          <div className={styles.keybindingsToolbar}>
            <SearchField
              label={t('settings.keybindings.filterLabel')}
              placeholder={t('settings.keybindings.filterPlaceholder')}
              value={kbQuery}
              onChange={setKbQuery}
            />
            <Button onPress={() => onOpenConfigFile('keybindings')}>
              {t('settings.openKeybindingsJson')}
            </Button>
            {keybindingOverrides.length > 0 ? (
              <Button onPress={() => setPendingReset('keybindings')}>
                {t('settings.keybindings.resetAll')}
              </Button>
            ) : null}
          </div>

          {recordingCommandId ? (
            <div
              ref={recorderRef}
              role="region"
              aria-label="Shortcut recorder"
              data-shortcut-recorder="true"
              tabIndex={0}
              className={styles.recorderBanner}
              onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
                e.preventDefault();
                e.stopPropagation();
                if (e.key === 'Escape') {
                  setRecordingCommandId(null);
                  return;
                }
                const combo = formatKeyboardEventShortcut(e.nativeEvent);
                if (!combo) return;
                setKeybindingOverride(recordingCommandId, combo);
                setRecordingCommandId(null);
              }}
            >
              <span>{t('settings.keybindings.recordingHint', { id: recordingCommandId })}</span>
              <Button size="sm" onPress={() => setRecordingCommandId(null)}>
                {t('modals.cancel')}
              </Button>
            </div>
          ) : null}

          {filteredBindings.length === 0 ? (
            <EmptyState
              icon="search"
              compact
              title={t('settings.keybindings.emptyTitle')}
              description={t('settings.keybindings.emptyDesc')}
              action={
                kbQuery ? (
                  <Button size="sm" onPress={() => setKbQuery('')}>
                    {t('settings.keybindings.clearFilter')}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            filteredBindings.map((entry) => (
              <div key={entry.command.id} className={styles.kbRow}>
                <div className={styles.kbMeta}>
                  <span>{entry.command.title}</span>
                  <span className={styles.kbId}>{entry.command.id}</span>
                </div>
                <div className={styles.kbControls}>
                  {entry.conflictingCommandIds.length > 0 ? (
                    <Badge tone="danger">
                      {t('settings.keybindings.conflict', { count: entry.conflictingCommandIds.length })}
                    </Badge>
                  ) : null}
                  <Kbd>{formatShortcutDisplay(entry.shortcut)}</Kbd>
                  <Button
                    size="sm"
                    ariaLabel={`Edit shortcut for ${entry.command.title}`}
                    onPress={() => setRecordingCommandId(entry.command.id)}
                  >
                    {t('settings.keybindings.edit')}
                  </Button>
                  {entry.isCustom ? (
                    <Button
                      size="sm"
                      onPress={() => resetKeybinding(entry.command.id)}
                    >
                      {t('settings.keybindings.reset')}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </>
      );
    }

    if (activeSection === 'files') {
      return (
        <>
          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.files.defaultEncoding')}</div>
            <Select
              label={t('settings.files.defaultEncoding')}
              value={settings.defaultEncoding}
              onChange={(val) =>
                updateSettings({ defaultEncoding: val as typeof DEFAULT_SETTINGS.defaultEncoding })
              }
              options={[
                { value: 'utf8', label: 'UTF-8' },
                { value: 'utf8_bom', label: 'UTF-8 with BOM' },
                { value: 'utf16_le', label: 'UTF-16 LE' },
                { value: 'windows1252', label: 'Windows-1252' },
              ]}
            />
          </div>
          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.files.defaultEol')}</div>
            <RadioGroup
              label={t('settings.files.defaultEol')}
              variant="segmented"
              value={settings.defaultEol}
              onChange={(val) => updateSettings({ defaultEol: val as 'LF' | 'CRLF' | 'CR' })}
              options={[
                { value: 'LF', label: 'LF' },
                { value: 'CRLF', label: 'CRLF' },
                { value: 'CR', label: 'CR' },
              ]}
            />
          </div>
          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.files.autoDetectEncoding')}</div>
            <Switch
              ariaLabel={t('settings.files.autoDetectEncoding')}
              isSelected={settings.autoDetectEncoding}
              onChange={(autoDetectEncoding) => updateSettings({ autoDetectEncoding })}
            />
          </div>
          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.files.hugeThreshold')}</div>
            <NumberField
              label={t('settings.files.hugeThreshold')}
              value={settings.hugeFileThresholdMb}
              min={1}
              max={200}
              onChange={(hugeFileThresholdMb) => updateSettings({ hugeFileThresholdMb })}
            />
          </div>
        </>
      );
    }

    if (activeSection === 'search') {
      return (
        <>
          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.search.regexDefault')}</div>
            <Switch
              ariaLabel={t('settings.search.regexDefault')}
              isSelected={settings.searchRegexDefault}
              onChange={(searchRegexDefault) => updateSettings({ searchRegexDefault })}
            />
          </div>
          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.search.matchCaseDefault')}</div>
            <Switch
              ariaLabel={t('settings.search.matchCaseDefault')}
              isSelected={settings.searchMatchCaseDefault}
              onChange={(searchMatchCaseDefault) => updateSettings({ searchMatchCaseDefault })}
            />
          </div>
          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.search.excludeGlobs')}</div>
            <TextField
              label={t('settings.search.excludeGlobs')}
              value={settings.searchDefaultExcludeGlobs}
              onChange={(searchDefaultExcludeGlobs) => updateSettings({ searchDefaultExcludeGlobs })}
            />
          </div>
        </>
      );
    }

    if (activeSection === 'terminal') {
      return (
        <>
          <div className={styles.settingRow}>
            <div>
              <div className={styles.settingLabel}>{t('settings.terminal.shellProfile')}</div>
              <div className={styles.settingDesc}>{t('settings.terminal.shellProfileDesc')}</div>
            </div>
            <TextField
              label={t('settings.terminal.shellProfile')}
              value={settings.terminalShell}
              onChange={(terminalShell) => updateSettings({ terminalShell })}
            />
          </div>
          <div className={styles.settingRow}>
            <div className={styles.settingLabel}>{t('settings.terminal.fontSize')}</div>
            <NumberField
              label={t('settings.terminal.fontSize')}
              value={settings.terminalFontSize}
              min={10}
              max={28}
              onChange={(terminalFontSize) => updateSettings({ terminalFontSize })}
            />
          </div>
        </>
      );
    }

    if (activeSection === 'plugins') {
      return (
        <>
          <div className={styles.settingRow}>
            <div>
              <div className={styles.settingLabel}>{t('settings.plugins.enable')}</div>
              <div className={styles.settingDesc}>{t('settings.plugins.enableDesc')}</div>
            </div>
            <Switch
              ariaLabel={t('settings.plugins.enable')}
              isSelected={settings.pluginsEnabled}
              onChange={(pluginsEnabled) => updateSettings({ pluginsEnabled })}
            />
          </div>
          {BUILTIN_PLUGINS.map((plugin) => (
            <div key={plugin.id} className={styles.settingRow}>
              <div>
                <div className={styles.settingLabel}>
                  {plugin.name}{' '}
                  <span className={styles.versionTag}>v{plugin.version}</span>
                </div>
                <div className={styles.settingDesc}>{plugin.description}</div>
              </div>
              <div className={styles.permList}>
                {plugin.permissions.map((perm) => (
                  <Badge key={perm}>{perm}</Badge>
                ))}
              </div>
            </div>
          ))}
        </>
      );
    }

    return (
      <>
        <div className={styles.settingRow}>
          <div className={styles.aboutBrand}>
            <BrandLogo size={38} decorative={false} label="NotepadPeak logo" />
            <div>
              <div className={styles.settingLabel}>NotepadPeak</div>
              <div className={styles.settingDesc}>{t('settings.about.stack')}</div>
            </div>
          </div>
          <Badge tone="accent">v0.1.0</Badge>
        </div>
        <div className={styles.settingRow}>
          <div>
            <div className={styles.settingLabel}>{t('settings.about.settingsFile')}</div>
            <div className={styles.settingDesc}>{settingsPath}</div>
          </div>
          <Button onPress={() => onOpenConfigFile('settings')}>{t('settings.openJson')}</Button>
        </div>
        <div className={styles.settingRow}>
          <div>
            <div className={styles.settingLabel}>{t('settings.about.keybindingsFile')}</div>
            <div className={styles.settingDesc}>{keybindingsPath}</div>
          </div>
          <Button onPress={() => onOpenConfigFile('keybindings')}>
            {t('settings.openKeybindingsJson')}
          </Button>
        </div>
      </>
    );
  };

  return (
    <section className={styles.root} aria-label="Settings">
      <nav className={styles.rail} aria-label="Settings sections">
        <div className={styles.railHeader}>{t('settings.title')}</div>
        {SECTIONS.map((sec) => {
          const isActive = activeSection === sec.id;
          return (
            <div
              key={sec.id}
              role="button"
              tabIndex={0}
              aria-current={isActive ? 'page' : undefined}
              className={clsx(styles.navItem, isActive && styles.navItemActive)}
              onClick={() => setActiveSection(sec.id)}
              onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveSection(sec.id);
                }
              }}
            >
              {t(sec.labelKey)}
            </div>
          );
        })}

        <div className={styles.railFooter}>
          <Button size="sm" onPress={() => onOpenConfigFile('settings')}>
            {t('settings.openJson')}
          </Button>
          <Button size="sm" onPress={() => setPendingReset('settings')}>
            {t('settings.resetDefaults')}
          </Button>
        </div>
      </nav>

      <div className={styles.contentWrap}>
        <ScrollArea className={styles.scrollArea}>
          <div className={styles.content}>
            <div className={styles.headerRow}>
              <h2 className={styles.sectionTitle}>
                {t(`settings.sections.${activeSection}`)}
              </h2>
              {onClose ? (
                <IconButton icon="close" label={t('settings.closeSettings')} onPress={onClose} />
              ) : null}
            </div>
            {renderSection()}
          </div>
        </ScrollArea>
      </div>

      <Modal
        isOpen={pendingReset !== null}
        onClose={() => setPendingReset(null)}
        title={
          pendingReset === 'keybindings'
            ? t('settings.confirmReset.keybindingsTitle')
            : t('settings.confirmReset.settingsTitle')
        }
        width={400}
        footer={
          <>
            <Button onPress={() => setPendingReset(null)}>{t('modals.cancel')}</Button>
            <Button
              variant="danger"
              onPress={() => {
                if (pendingReset === 'keybindings') {
                  resetAllKeybindings();
                } else if (pendingReset === 'settings') {
                  resetSettings();
                }
                setPendingReset(null);
              }}
            >
              {t('settings.confirmReset.confirm')}
            </Button>
          </>
        }
      >
        {pendingReset === 'keybindings'
          ? t('settings.confirmReset.keybindingsBody')
          : t('settings.confirmReset.settingsBody')}
      </Modal>
    </section>
  );
}

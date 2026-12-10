import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import pkg from '../../../package.json';
import {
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
import { toVscodeThemeOverride, useExtensionStore } from '../../stores/extensionStore';
import { useExtHostStore } from '../../stores/extHostStore';
import { useLspStore } from '../../stores/lspStore';
import { useSettingsStore, type SettingsSectionId } from '../../stores/settingsStore';
import {
  Badge,
  BrandLogo,
  Button,
  EmptyState,
  Icon,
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
  type IconName,
  type ThemeId,
} from '../../ui';
import styles from './SettingsView.module.css';

const LSP_INSTALL_HINTS: Record<string, string> = {
  rust: 'rustup component add rust-analyzer',
  typescript: 'npm i -g typescript-language-server typescript',
  javascript: 'npm i -g typescript-language-server typescript',
  python: 'npm i -g pyright',
  go: 'go install golang.org/x/tools/gopls@latest',
  cpp: 'winget install LLVM.LLVM',
};

export interface SettingsViewProps {
  onOpenConfigFile: (kind: 'settings' | 'keybindings') => void;
  onOpenExtensionStore?: () => void;
  onClose?: () => void;
}

const SECTIONS: readonly { id: SettingsSectionId; labelKey: string; icon: IconName }[] = [
  { id: 'appearance', labelKey: 'settings.sections.appearance', icon: 'sun' },
  { id: 'editor', labelKey: 'settings.sections.editor', icon: 'code' },
  { id: 'keybindings', labelKey: 'settings.sections.keybindings', icon: 'command' },
  { id: 'files', labelKey: 'settings.sections.files', icon: 'folder' },
  { id: 'search', labelKey: 'settings.sections.search', icon: 'search' },
  { id: 'terminal', labelKey: 'settings.sections.terminal', icon: 'terminal' },
  { id: 'plugins', labelKey: 'settings.sections.plugins', icon: 'columns' },
  { id: 'about', labelKey: 'settings.sections.about', icon: 'info' },
];

/** Settings & Keybindings editor matching flint_settings_preferences_dark. */
export function SettingsView({ onOpenConfigFile, onOpenExtensionStore, onClose }: SettingsViewProps) {
  const { t } = useTranslation();
  const {
    resolvedTheme,
    extensionTheme,
    setExtensionTheme,
    setTheme,
    setAnimationSpeed,
    setReduceAnimations,
  } = useTheme();
  const {
    installed: installedExtensions,
    setActiveVscodeThemeId,
  } = useExtensionStore();
  const { servers: lspServers, detectServers, startServer, stopServer } = useLspStore();
  const {
    status: extHostStatus,
    refreshStatus: refreshExtHost,
    ensureStarted: startExtHost,
    stopHost: stopExtHost,
    activateExtensions,
  } = useExtHostStore();

  useEffect(() => {
    void detectServers();
    void refreshExtHost();
  }, [detectServers, refreshExtHost]);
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

  const handleAnimationSpeed = (val: string) => {
    const next = val as AnimationSpeed;
    const reduce = next === 'off';
    setAnimationSpeed(next);
    setReduceAnimations(reduce);
    updateSettings({ animationSpeed: next, reduceAnimations: reduce });
  };

  const installedThemes = useMemo(
    () => installedExtensions.filter((e) => e.enabled).flatMap((e) => e.themes),
    [installedExtensions],
  );

  const renderSection = () => {
    if (activeSection === 'appearance') {
      const polarityCards: readonly { id: ThemeId; label: string; hex: string; cls: string }[] = [
        { id: 'dark', label: t('settings.appearance.themeDark'), hex: '#141415', cls: 'cardDark' },
        { id: 'light', label: t('settings.appearance.themeLight'), hex: '#FAFAFA', cls: 'cardLight' },
        { id: 'amoled', label: t('settings.appearance.themeAmoled'), hex: '#000000', cls: 'cardAmoled' },
      ];
      return (
        <>
          <div className={styles.themeCardsBlock}>
            <div className={styles.settingBlockHeader}>
              <div>
                <div className={styles.settingLabel}>{t('settings.appearance.theme')}</div>
                <div className={styles.settingDesc}>{t('settings.appearance.themeDesc')}</div>
              </div>
              {extensionTheme ? (
                <Button
                  size="sm"
                  onPress={() => {
                    setExtensionTheme(null);
                    setActiveVscodeThemeId(null);
                  }}
                >
                  Reset VS Code theme ({extensionTheme.label})
                </Button>
              ) : null}
            </div>
            <div
              role="radiogroup"
              aria-label={t('settings.appearance.theme')}
              className={styles.themeCardGrid}
            >
              {polarityCards.map((card) => {
                const checked = !extensionTheme && settings.theme === card.id;
                return (
                  <div
                    key={card.id}
                    role="radio"
                    tabIndex={0}
                    aria-label={card.label}
                    aria-checked={checked}
                    className={clsx(styles.themeCard, checked && styles.themeCardActive)}
                    onClick={() => {
                      setExtensionTheme(null);
                      setActiveVscodeThemeId(null);
                      handleThemeChange(card.id);
                    }}
                    onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setExtensionTheme(null);
                        setActiveVscodeThemeId(null);
                        handleThemeChange(card.id);
                      }
                    }}
                  >
                    <div className={clsx(styles.themeMiniPreview, styles[card.cls])}>
                      <span className={styles.themeMiniSidebar} />
                      <span className={styles.themeMiniLines}>
                        <span />
                        <span className={styles.themeMiniEmber} />
                      </span>
                    </div>
                    <div className={styles.themeCardFooter}>
                      <span>{card.label}</span>
                      <span className={styles.themeCardHex}>{card.hex}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {installedThemes.length > 0 ? (
            <div className={styles.settingRow}>
              <div>
                <div className={styles.settingLabel}>VS Code Color Theme (.vsix)</div>
                <div className={styles.settingDesc}>Apply colors extracted from installed Extension Store themes</div>
              </div>
              <div className={styles.permList}>
                {installedThemes.map((vt) => (
                  <Button
                    key={vt.id}
                    size="sm"
                    variant={extensionTheme?.id === vt.id ? 'primary' : 'default'}
                    onPress={() => {
                      setExtensionTheme(toVscodeThemeOverride(vt));
                      setActiveVscodeThemeId(vt.id);
                    }}
                  >
                    {vt.label}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}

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
            <div>
              <div className={styles.settingLabel}>{t('settings.appearance.animationSpeed')}</div>
              <div className={styles.settingDesc}>{t('settings.appearance.reduceAnimationsDesc')}</div>
            </div>
            <RadioGroup
              label={t('settings.appearance.animationSpeed')}
              variant="segmented"
              value={settings.reduceAnimations ? 'off' : settings.animationSpeed}
              onChange={handleAnimationSpeed}
              options={[
                { value: 'off', label: t('settings.appearance.speedOff') },
                { value: 'reduced', label: t('settings.appearance.speedReduced') },
                { value: 'normal', label: t('settings.appearance.speedNormal') },
              ]}
            />
          </div>

          <div className={styles.previewBox} aria-label="Live code preview">
            <div className={styles.previewHeader}>
              <span>Preview · {settings.fontFamily}</span>
              <span>{settings.fontSize}px · {settings.useSpaces ? `Spaces: ${settings.indentSize}` : 'Tabs'}</span>
            </div>
            <pre
              className={styles.previewCode}
              style={{ fontFamily: settings.fontFamily, fontSize: `${settings.fontSize}px` }}
            >
              <span style={{ color: 'var(--syn-k)' }}>export async function</span>{' '}
              <span style={{ color: 'var(--syn-f)' }}>openFile</span>(path: <span style={{ color: 'var(--syn-t)' }}>string</span>) {'{\n'}
              {`${settings.useSpaces ? ' '.repeat(settings.indentSize) : '\t'}`}
              <span style={{ color: 'var(--syn-c)' }}>// Guard binary payloads cleanly</span>{'\n'}
              {`${settings.useSpaces ? ' '.repeat(settings.indentSize) : '\t'}`}
              <span style={{ color: 'var(--syn-k)' }}>return</span>{' '}
              <span style={{ color: 'var(--syn-s)' }}>&quot;ready&quot;</span>;{'\n}'}
            </pre>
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {onOpenExtensionStore ? (
                <Button size="sm" leftIcon="extension" onPress={onOpenExtensionStore}>
                  Extension Store
                </Button>
              ) : null}
              <Switch
                ariaLabel={t('settings.plugins.enable')}
                isSelected={settings.pluginsEnabled}
                onChange={(pluginsEnabled) => updateSettings({ pluginsEnabled })}
              />
            </div>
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
          {installedExtensions.map((ext) => (
            <div key={ext.id} className={styles.settingRow}>
              <div>
                <div className={styles.settingLabel}>
                  {ext.display_name}{' '}
                  <span className={styles.versionTag}>v{ext.version} · {ext.compatibility}</span>
                </div>
                <div className={styles.settingDesc}>{ext.description}</div>
              </div>
              <div className={styles.permList}>
                {ext.permissions.map((perm) => (
                  <Badge key={perm}>{perm}</Badge>
                ))}
              </div>
            </div>
          ))}
          <div className={styles.settingRow}>
            <div>
              <div className={styles.settingLabel}>Native Language Servers (LSP)</div>
              <div className={styles.settingDesc}>
                Detects rust-analyzer, typescript-language-server, pyright, gopls, and clangd in PATH or installed .vsix bundles
              </div>
            </div>
            <Button size="sm" leftIcon="refresh" onPress={() => void detectServers()}>
              Rescan
            </Button>
          </div>
          <div className={styles.settingRow}>
            <div>
              <div className={styles.settingLabel}>
                VS Code Extension Host (Node Sidecar)
              </div>
              <div className={styles.settingDesc}>
                {extHostStatus.running
                  ? `${extHostStatus.runtime_name} running · ${extHostStatus.activated_ids.length} active · ${extHostStatus.registered_commands.length} commands`
                  : extHostStatus.available
                    ? `${extHostStatus.runtime_name} detected (${extHostStatus.runtime_path}) · Ready to run .vsix JS extensions`
                    : 'Node.js runtime not found in PATH'}
              </div>
            </div>
            <div className={styles.permList}>
              <Badge tone={extHostStatus.running ? 'accent' : extHostStatus.available ? 'success' : 'default'}>
                {extHostStatus.running ? 'Running' : extHostStatus.available ? 'Ready' : 'Missing Node'}
              </Badge>
              {extHostStatus.available ? (
                <Button
                  size="sm"
                  onPress={() => {
                    if (extHostStatus.running) {
                      void stopExtHost();
                    } else {
                      void startExtHost(null).then((ok) => {
                        if (ok) void activateExtensions(installedExtensions, null);
                      });
                    }
                  }}
                >
                  {extHostStatus.running ? 'Stop Host' : 'Start Host'}
                </Button>
              ) : null}
            </div>
          </div>
          {lspServers.map((srv) => (
            <div key={srv.language_id} className={styles.settingRow}>
              <div>
                <div className={styles.settingLabel}>
                  {srv.server_name}{' '}
                  <span className={styles.versionTag}>{srv.language_id}</span>
                </div>
                <div className={styles.settingDesc}>{srv.command} · {srv.source}</div>
              </div>
              <div className={styles.permList}>
                <Badge tone={srv.running ? 'accent' : srv.available ? 'success' : 'default'}>
                  {srv.running ? 'Running' : srv.available ? 'Available' : 'Not in PATH'}
                </Badge>
                {srv.available ? (
                  <Button
                    size="sm"
                    onPress={() =>
                      srv.running
                        ? void stopServer(srv.language_id)
                        : void startServer(srv.language_id, null)
                    }
                  >
                    {srv.running ? 'Stop' : 'Start'}
                  </Button>
                ) : LSP_INSTALL_HINTS[srv.language_id] ? (
                  <Button
                    size="sm"
                    leftIcon="copy"
                    onPress={() => {
                      const cmd = LSP_INSTALL_HINTS[srv.language_id];
                      if (cmd) void navigator.clipboard?.writeText(cmd);
                    }}
                  >
                    Copy install cmd
                  </Button>
                ) : null}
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
            <BrandLogo
              size={38}
              decorative={false}
              label="Flint logo"
              variant={resolvedTheme === 'dark' ? 'dark' : 'light'}
            />
            <div>
              <div className={styles.settingLabel}>Flint</div>
              <div className={styles.settingDesc}>{t('settings.about.stack')}</div>
            </div>
          </div>
          <Badge tone="accent">{`v${pkg.version}`}</Badge>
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
              <Icon name={sec.icon} size={16} />
              <span>{t(sec.labelKey)}</span>
            </div>
          );
        })}

        <div className={styles.railFooter}>
          <div className={styles.versionTag}>{`Flint v${pkg.version}`}</div>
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

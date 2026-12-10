import { useEffect, useId, useMemo, useState } from 'react';
import clsx from 'clsx';
import type { InstalledExtensionRecord, VscodeExtensionSummary } from '../../core/ipc/bindings';
import { computeHashDigest } from '../../core/ipc/fileService';
import {
  BUILTIN_SANDBOX_CATALOG,
  toVscodeThemeOverride,
  useExtensionStore,
  type ExtensionCategory,
} from '../../stores/extensionStore';
import { useTheme } from '../../themes';
import { Button, Icon, Kbd, Modal, Spinner, useToast } from '../../ui';
import { TextInputPrimitive } from '../../ui/TextField/TextInputPrimitive';
import {
  describeExtensionUsage,
  ExtensionPreviewShot,
  resolveExtensionIcon,
} from './ExtensionPreviewShot';
import styles from './ExtensionStoreView.module.css';

function formatInstalls(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}k`;
  return String(count);
}

function getCompatibilityLabel(compat: string): string {
  if (compat === 'worker-native') return 'Sandboxed Worker';
  if (compat === 'theme-snippet') return 'Theme / Snippet (.vsix)';
  if (compat === 'partial') return 'Partial (.vsix + Sidecar)';
  if (compat === 'sidecar-host') return 'VS Code Sidecar (Node)';
  return 'VS Code Host only';
}

export interface ExtensionStoreViewProps {
  onBackToEditor?: () => void;
}

const SAMPLE_MANIFEST = JSON.stringify(
  {
    id: 'local.line-counter',
    name: 'flint-line-counter',
    version: '1.0.0',
    description: 'Counts non-empty lines inside an isolated Web Worker.',
    permissions: ['editor:read', 'ui:toast'],
    commands: [{ id: 'countNonEmpty', title: 'Count Non-Empty Lines' }],
    workerSource:
      'function handle(cmd, text) { const n = text.split("\\n").filter(Boolean).length; return { toastTitle: "Non-empty lines", toastDescription: n + " lines" }; }',
  },
  null,
  2,
);

/** Extension Store & Detail backed by live Open VSX VS Code Registry + Flint Sandboxed Workers. */
export function ExtensionStoreView({ onBackToEditor }: ExtensionStoreViewProps) {
  const { push } = useToast();
  const { setExtensionTheme, extensionTheme } = useTheme();
  const {
    catalog,
    installed,
    detailsById,
    selectedExtensionId,
    activeCategory,
    searchQuery,
    filterText,
    loadingCatalog,
    installingId,
    registrySource,
    activeVscodeThemeId,
    errorMessage,
    hydrateInstalled,
    searchCatalog,
    selectExtension,
    installExtension,
    installFromManifestJson,
    toggleEnabled,
    uninstall,
    setCategory,
    setFilterText,
    setActiveVscodeThemeId,
  } = useExtensionStore();

  const [detailTab, setDetailTab] = useState<'readme' | 'permissions' | 'changelog'>('readme');
  const [inspectManifestTarget, setInspectManifestTarget] = useState<string | null>(null);
  const [manifestModalOpen, setManifestModalOpen] = useState(false);
  const [manifestInput, setManifestInput] = useState(SAMPLE_MANIFEST);
  const [manifestSha256, setManifestSha256] = useState('');
  const [runtimeScope, setRuntimeScope] = useState<'all' | 'theme-snippet' | 'worker-native' | 'sidecar'>('all');
  const filterInputId = useId();
  const registrySearchId = useId();

  useEffect(() => {
    if (!manifestModalOpen) return;
    let active = true;
    void computeHashDigest('sha256', manifestInput).then((digest) => {
      if (active) setManifestSha256(digest);
    });
    return () => {
      active = false;
    };
  }, [manifestModalOpen, manifestInput]);

  useEffect(() => {
    void hydrateInstalled();
    if (catalog.length === BUILTIN_SANDBOX_CATALOG.length) {
      void searchCatalog('', 'all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedExtensionId) return;
    const handleShortcut = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      document.getElementById(filterInputId)?.focus();
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [selectedExtensionId, filterInputId]);

  const installedMap = useMemo(
    () => new Map<string, InstalledExtensionRecord>(installed.map((rec) => [rec.id, rec])),
    [installed],
  );

  const visibleExtensions = useMemo(() => {
    const filter = filterText.trim().toLowerCase();
    let list: VscodeExtensionSummary[] = [];

    if (activeCategory === 'installed') {
      list = installed.map((rec) => ({
        id: rec.id,
        namespace: rec.namespace,
        name: rec.name,
        display_name: rec.display_name,
        description: rec.description,
        version: rec.version,
        download_count: 0,
        verified: true,
        download_url: '',
        readme_url: null,
        icon_url: null,
        categories: rec.themes.length > 0 ? ['Themes'] : [],
        compatibility: rec.compatibility,
        updated_at: '',
      }));
    } else {
      list = catalog.filter((item) => {
        if (activeCategory === 'themes') {
          return item.compatibility === 'theme-snippet' || item.categories.some((c) => c.toLowerCase().includes('theme'));
        }
        if (activeCategory === 'formatters') {
          return item.categories.some((c) => /format|language|lint/i.test(c)) || item.compatibility === 'worker-native';
        }
        return true;
      });
    }

    if (runtimeScope !== 'all') {
      list = list.filter((item) => {
        if (runtimeScope === 'sidecar') {
          return item.compatibility === 'sidecar-host' || item.compatibility === 'partial';
        }
        return item.compatibility === runtimeScope;
      });
    }

    if (!filter) return list;
    return list.filter(
      (item) =>
        item.display_name.toLowerCase().includes(filter) ||
        item.description.toLowerCase().includes(filter) ||
        item.id.toLowerCase().includes(filter) ||
        item.compatibility.toLowerCase().includes(filter),
    );
  }, [activeCategory, catalog, installed, filterText, runtimeScope]);

  const counts = useMemo(
    () => ({
      all: catalog.length,
      installed: installed.length,
      themes: catalog.filter((c) => c.compatibility === 'theme-snippet').length,
      formatters: catalog.filter(
        (c) => c.compatibility === 'worker-native' || c.categories.some((x) => /format|language|lint/i.test(x)),
      ).length,
    }),
    [catalog, installed],
  );

  const handleInstall = async (summary: VscodeExtensionSummary) => {
    const rec = await installExtension(summary);
    if (!rec) {
      push({ title: 'Install failed', description: useExtensionStore.getState().errorMessage ?? 'Error', tone: 'danger' });
      return;
    }
    if (rec.themes.length > 0) {
      const firstTheme = rec.themes[0]!;
      setExtensionTheme(toVscodeThemeOverride(firstTheme));
      setActiveVscodeThemeId(firstTheme.id);
      push({
        title: `Installed ${rec.display_name}`,
        description: `Applied VS Code theme "${firstTheme.label}"`,
        tone: 'success',
      });
    } else if (rec.snippets.length > 0) {
      push({
        title: `Installed ${rec.display_name}`,
        description: `Loaded ${rec.snippets.length} snippets into CodeMirror`,
        tone: 'success',
      });
    } else {
      push({
        title: `Installed ${rec.display_name}`,
        description:
          rec.compatibility === 'vscode-host-only'
            ? 'Manifest stored locally (requires VS Code Node Extension Host for JS runtime)'
            : 'Enabled in sandboxed worker runtime',
        tone: 'info',
      });
    }
  };

  const handleApplyTheme = (rec: InstalledExtensionRecord, themeIndex = 0) => {
    const target = rec.themes[themeIndex] ?? rec.themes[0];
    if (!target) return;
    setExtensionTheme(toVscodeThemeOverride(target));
    setActiveVscodeThemeId(target.id);
    push({ title: `Applied theme: ${target.label}`, tone: 'success' });
  };

  const selectedSummary = useMemo(() => {
    if (!selectedExtensionId) return null;
    const fromCatalog = catalog.find((c) => c.id === selectedExtensionId);
    if (fromCatalog) return fromCatalog;
    const fromInstalled = installedMap.get(selectedExtensionId);
    if (!fromInstalled) return null;
    return {
      id: fromInstalled.id,
      namespace: fromInstalled.namespace,
      name: fromInstalled.name,
      display_name: fromInstalled.display_name,
      description: fromInstalled.description,
      version: fromInstalled.version,
      download_count: 0,
      verified: true,
      download_url: '',
      readme_url: null,
      icon_url: null,
      categories: fromInstalled.themes.length > 0 ? ['Themes'] : [],
      compatibility: fromInstalled.compatibility,
      updated_at: '',
    } satisfies VscodeExtensionSummary;
  }, [selectedExtensionId, catalog, installedMap]);

  if (selectedSummary) {
    const detail = detailsById[selectedSummary.id];
    const installedRec = installedMap.get(selectedSummary.id);
    const permissions = installedRec?.permissions ?? detail?.permissions ?? ['metadata:read'];

    return (
      <div className={styles.rootDetail} data-testid="extension-detail-view">
        <div className={styles.detailWrap}>
          <div>
            <div
              role="button"
              tabIndex={0}
              className={styles.backBtn}
              onClick={() => void selectExtension(null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  void selectExtension(null);
                }
              }}
            >
              <Icon name="arrow-left" size={16} />
              <span>Back to Extension Store</span>
            </div>
          </div>

          <header className={styles.detailHero}>
            <div className={styles.storeTitleGroup}>
              <div className={styles.detailIconBox}>
                <Icon name={resolveExtensionIcon(selectedSummary)} size={24} />
              </div>
              <div>
                <div className={styles.cardTitleLine}>
                  <h1 className={styles.heroTitle}>{selectedSummary.display_name}</h1>
                  <span className={styles.versionMono}>v{selectedSummary.version}</span>
                  <span className={styles.statusPill}>
                    {selectedSummary.verified ? 'Verified' : 'Community'}
                  </span>
                  <span className={clsx(styles.statusPill, styles.statusPillCompat)}>
                    {getCompatibilityLabel(selectedSummary.compatibility)}
                  </span>
                </div>
                <p className={styles.heroSubtitle}>
                  {selectedSummary.namespace}
                  {selectedSummary.download_count > 0
                    ? ` · ${formatInstalls(selectedSummary.download_count)} installs`
                    : ''}
                  {selectedSummary.description ? ` · ${selectedSummary.description}` : ''}
                </p>
              </div>
            </div>

            <div className={styles.storeActionsRow}>
              <Button
                size="sm"
                leftIcon="braces"
                onPress={() =>
                  setInspectManifestTarget(
                    installedRec?.manifest_json ??
                      JSON.stringify(
                        {
                          id: selectedSummary.id,
                          displayName: selectedSummary.display_name,
                          version: selectedSummary.version,
                          downloadUrl: selectedSummary.download_url,
                          compatibility: selectedSummary.compatibility,
                        },
                        null,
                        2,
                      ),
                  )
                }
              >
                Inspect manifest
              </Button>
              {installedRec ? (
                <>
                  {installedRec.themes.length === 1 ? (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon="palette"
                      onPress={() => handleApplyTheme(installedRec, 0)}
                    >
                      Apply theme
                    </Button>
                  ) : null}
                  {!installedRec.install_dir.startsWith('builtin://') ? (
                    <Button
                      variant="danger"
                      size="sm"
                      leftIcon="trash"
                      onPress={() => void uninstall(installedRec.id)}
                    >
                      Uninstall
                    </Button>
                  ) : null}
                </>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon="download"
                  isLoading={installingId === selectedSummary.id}
                  onPress={() => void handleInstall(selectedSummary)}
                >
                  Install v{selectedSummary.version}
                </Button>
              )}
            </div>
          </header>

          {installedRec && installedRec.themes.length > 0 ? (
            <section className={styles.variantsBar} aria-label="Theme variants">
              <span className={styles.variantsLabel}>
                Color themes ({installedRec.themes.length})
              </span>
              <div className={styles.variantsList}>
                {installedRec.themes.map((variant, idx) => {
                  const isActive = activeVscodeThemeId === variant.id;
                  return (
                    <div
                      key={variant.id}
                      role="button"
                      tabIndex={0}
                      className={clsx(styles.variantBtn, isActive && styles.variantBtnActive)}
                      onClick={() => handleApplyTheme(installedRec, idx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleApplyTheme(installedRec, idx);
                        }
                      }}
                    >
                      <span
                        className={styles.variantSwatch}
                        style={{ backgroundColor: variant.bg ?? 'var(--pn)', borderColor: variant.accent ?? 'var(--bd)' }}
                        aria-hidden="true"
                      />
                      <span>{variant.label}</span>
                      <span className={styles.versionMono}>{variant.ui_theme}</span>
                    </div>
                  );
                })}
                {installedRec.themes.some((t) => t.id === activeVscodeThemeId) ? (
                  <Button
                    size="sm"
                    onPress={() => {
                      setExtensionTheme(null);
                      setActiveVscodeThemeId(null);
                    }}
                  >
                    Reset to Graphite
                  </Button>
                ) : null}
              </div>
            </section>
          ) : null}

          <div role="tablist" aria-label="Extension sections" className={styles.detailTabs}>
            <div
              role="tab"
              tabIndex={0}
              aria-selected={detailTab === 'readme'}
              className={clsx(styles.detailTabBtn, detailTab === 'readme' && styles.detailTabBtnActive)}
              onClick={() => setDetailTab('readme')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setDetailTab('readme');
                }
              }}
            >
              <Icon name="file" size={15} />
              <span>README</span>
            </div>
            <div
              role="tab"
              tabIndex={0}
              aria-selected={detailTab === 'permissions'}
              className={clsx(styles.detailTabBtn, detailTab === 'permissions' && styles.detailTabBtnActive)}
              onClick={() => setDetailTab('permissions')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setDetailTab('permissions');
                }
              }}
            >
              <Icon name="shield" size={15} />
              <span>Permissions ({permissions.length})</span>
            </div>
            <div
              role="tab"
              tabIndex={0}
              aria-selected={detailTab === 'changelog'}
              className={clsx(styles.detailTabBtn, detailTab === 'changelog' && styles.detailTabBtnActive)}
              onClick={() => setDetailTab('changelog')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setDetailTab('changelog');
                }
              }}
            >
              <Icon name="history" size={15} />
              <span>Versions</span>
            </div>
          </div>

          <div className={styles.detailBodyGrid}>
            <section className={styles.detailCard}>
              {detailTab === 'readme' ? (
                <>
                  <h2 className={styles.cardTitle}>Visual Preview &amp; Overview</h2>
                  <p className={styles.usageHint}>
                    {describeExtensionUsage(selectedSummary, installedRec)}
                  </p>
                  <div className={styles.detailPreviewWrap}>
                    <ExtensionPreviewShot
                      summary={selectedSummary}
                      installed={installedRec}
                      mode="detail"
                    />
                  </div>
                  <pre className={styles.codeBlock}>
                    {detail?.readme_markdown || installedRec?.readme || selectedSummary.description}
                  </pre>
                </>
              ) : detailTab === 'permissions' ? (
                <>
                  <h2 className={styles.cardTitle}>Capability Grants &amp; Compatibility</h2>
                  <p className={styles.cardDesc}>
                    Flint runs native extensions inside a zero-network Web Worker sandbox and extracts VS Code Color
                    Themes and TextMate Snippets safely from `.vsix` archives.
                  </p>
                  <div className={styles.capTags}>
                    {permissions.map((perm) => (
                      <span key={perm} className={styles.capTag}>
                        {perm}
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <h2 className={styles.cardTitle}>Published Releases</h2>
                  {(detail?.versions ?? [selectedSummary.version]).map((v) => (
                    <div key={v} className={styles.sideRow}>
                      <span className={styles.versionMono}>v{v}</span>
                      <span className={styles.cardMeta}>{selectedSummary.namespace}</span>
                    </div>
                  ))}
                </>
              )}
            </section>

            <aside className={styles.detailCard}>
              <h2 className={styles.cardTitle}>Sandbox Permissions</h2>
              {permissions.map((perm) => (
                <div key={perm} className={styles.sideRow}>
                  <span className={styles.versionMono}>{perm}</span>
                  <span className={styles.cardMeta}>
                    {perm === 'vscode:host-api' ? 'Not executed' : 'Scoped'}
                  </span>
                </div>
              ))}
              {installedRec && installedRec.themes.length > 0 ? (
                <div className={styles.sideRow}>
                  <span>Bundled themes</span>
                  <span className={styles.versionMono}>{installedRec.themes.length}</span>
                </div>
              ) : null}
              {installedRec && installedRec.snippets.length > 0 ? (
                <div className={styles.sideRow}>
                  <span>Bundled snippets</span>
                  <span className={styles.versionMono}>{installedRec.snippets.length}</span>
                </div>
              ) : null}
            </aside>
          </div>
        </div>

        <Modal
          isOpen={inspectManifestTarget !== null}
          onClose={() => setInspectManifestTarget(null)}
          title="Extension Manifest"
          width={620}
        >
          <pre className={styles.codeBlock}>{inspectManifestTarget}</pre>
        </Modal>
      </div>
    );
  }

  const categoryItems: Array<{ id: ExtensionCategory; label: string; icon: 'grid' | 'success' | 'palette' | 'code'; count: number }> = [
    { id: 'all', label: 'All extensions', icon: 'grid', count: counts.all },
    { id: 'installed', label: 'Installed', icon: 'success', count: counts.installed },
    { id: 'themes', label: 'Themes & Snippets', icon: 'palette', count: counts.themes },
    { id: 'formatters', label: 'Formatters & LSP', icon: 'code', count: counts.formatters },
  ];

  return (
    <div className={styles.root} data-testid="extension-store-view">
      <aside className={styles.sidebar} aria-label="Installed and categories">
        <div role="search" className={styles.filterGroup} aria-label="Filter extension catalog">
          <div className={styles.filterHeaderRow}>
            <span id={filterInputId + '-lbl'} className={styles.sectionLabel}>
              Filter
            </span>
            <div className={styles.filterHeaderMeta}>
              <span className={styles.countMono}>
                {visibleExtensions.length}/{counts.all}
              </span>
              {filterText || runtimeScope !== 'all' ? (
                <div
                  role="button"
                  tabIndex={0}
                  className={styles.filterResetBtn}
                  onClick={() => {
                    setFilterText('');
                    setRuntimeScope('all');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setFilterText('');
                      setRuntimeScope('all');
                    }
                  }}
                >
                  Reset
                </div>
              ) : null}
            </div>
          </div>

          <div className={styles.filterShell}>
            <Icon name="filter" size={15} className={styles.filterLeadingIcon} />
            <TextInputPrimitive
              id={filterInputId}
              role="searchbox"
              ariaLabel="Filter"
              className={styles.filterFieldInput}
              placeholder="Name, ID, or scope"
              value={filterText}
              onChange={(val) => setFilterText(val)}
              onEscape={() => filterText && setFilterText('')}
            />
            {filterText.length > 0 ? (
              <div
                role="button"
                tabIndex={0}
                className={styles.inlineClearBtn}
                aria-label="Clear filter"
                onClick={() => {
                  setFilterText('');
                  document.getElementById(filterInputId)?.focus();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setFilterText('');
                    document.getElementById(filterInputId)?.focus();
                  }
                }}
              >
                <Icon name="close" size={14} />
              </div>
            ) : (
              <Kbd size="sm">/</Kbd>
            )}
          </div>

          <div className={styles.scopeChipsRow} role="group" aria-label="Runtime scope filter">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'theme-snippet', label: '.vsix' },
                { id: 'worker-native', label: 'Worker' },
                { id: 'sidecar', label: 'Sidecar' },
              ] as const
            ).map((scope) => (
              <div
                key={scope.id}
                role="button"
                tabIndex={0}
                aria-pressed={runtimeScope === scope.id}
                className={clsx(styles.scopeChip, runtimeScope === scope.id && styles.scopeChipActive)}
                onClick={() => setRuntimeScope(scope.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setRuntimeScope(scope.id);
                  }
                }}
              >
                {scope.label}
              </div>
            ))}
          </div>
        </div>

        <section className={styles.sidebarSection}>
          <span className={styles.sectionLabel}>Categories</span>
          {categoryItems.map((cat) => (
            <div
              key={cat.id}
              role="button"
              tabIndex={0}
              className={clsx(styles.categoryBtn, activeCategory === cat.id && styles.categoryBtnActive)}
              onClick={() => setCategory(cat.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setCategory(cat.id);
                }
              }}
            >
              <span className={styles.categoryLeft}>
                <Icon name={cat.icon} size={15} />
                <span>{cat.label}</span>
              </span>
              <span className={styles.countMono}>{cat.count}</span>
            </div>
          ))}
        </section>

        <section className={clsx(styles.sidebarSection, styles.sidebarSectionDivider)}>
          <span className={styles.sectionLabel}>Installed ({installed.length})</span>
          <div className={styles.installedMiniList}>
            {installed.map((rec) => (
              <div
                key={rec.id}
                role="button"
                tabIndex={0}
                className={styles.installedMiniItem}
                onClick={() => void selectExtension(rec.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void selectExtension(rec.id);
                  }
                }}
              >
                <span className={styles.installedMiniLeft}>
                  <Icon name={rec.themes.length > 0 ? 'palette' : 'extension'} size={14} />
                  <span className={styles.installedMiniName}>{rec.display_name}</span>
                </span>
                <span className={styles.versionMono}>{rec.version}</span>
              </div>
            ))}
          </div>
        </section>
      </aside>

      <main className={styles.main}>
        <header className={styles.storeHeader}>
          <div className={styles.storeTitleGroup}>
            <div className={styles.heroIconBox}>
              <Icon name="extension" size={20} />
            </div>
            <div>
              <h1 className={styles.heroTitle}>Extension Store</h1>
              <p className={styles.heroSubtitle}>
                VS Code Open VSX themes &amp; snippets (.vsix) alongside Zod-validated Web Worker plugins.
              </p>
            </div>
          </div>

          <div className={styles.storeActionsRow}>
            {extensionTheme ? (
              <Button
                size="sm"
                leftIcon="reset"
                onPress={() => {
                  setExtensionTheme(null);
                  setActiveVscodeThemeId(null);
                  push({ title: 'Restored default Graphite theme', tone: 'info' });
                }}
              >
                Reset theme
              </Button>
            ) : null}
            <Button
              size="sm"
              leftIcon="shield-check"
              onPress={() => setManifestModalOpen(true)}
            >
              Install from manifest
            </Button>
            {onBackToEditor ? (
              <Button size="sm" variant="ghost" onPress={onBackToEditor}>
                Back to editor
              </Button>
            ) : null}
          </div>
        </header>

        <div role="search" aria-label="Open VSX registry search">
          <div className={styles.searchBarRow}>
            <div className={styles.registrySearchShell}>
              <Icon name="search" size={16} className={styles.registrySearchIcon} />
              <TextInputPrimitive
                id={registrySearchId}
                role="searchbox"
                ariaLabel="Search Open VSX extensions"
                className={styles.registryInput}
                placeholder="Search Open VSX extensions or namespace"
                value={searchQuery}
                onChange={(val) => {
                  useExtensionStore.setState({ searchQuery: val });
                }}
                onEnter={() => void searchCatalog(searchQuery, activeCategory)}
                onEscape={() => {
                  if (searchQuery) useExtensionStore.setState({ searchQuery: '' });
                }}
              />
              <div className={styles.registryTrailingSlot}>
                {searchQuery.length > 0 ? (
                  <div
                    role="button"
                    tabIndex={0}
                    className={styles.inlineClearBtn}
                    aria-label="Clear registry search"
                    onClick={() => useExtensionStore.setState({ searchQuery: '' })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        useExtensionStore.setState({ searchQuery: '' });
                      }
                    }}
                  >
                    <Icon name="close" size={14} />
                  </div>
                ) : null}
                <Kbd size="sm">Enter</Kbd>
              </div>
            </div>

            <Button
              size="md"
              variant="primary"
              className={styles.searchActionBtn}
              onPress={() => void searchCatalog(searchQuery, activeCategory)}
            >
              Search registry
            </Button>
            <Button
              size="md"
              leftIcon="refresh"
              className={styles.searchActionBtn}
              onPress={() => void searchCatalog(searchQuery, activeCategory)}
            >
              Sync
            </Button>

            <div className={styles.registryStatus} aria-live="polite">
              {loadingCatalog ? (
                <>
                  <Spinner />
                  <span>Syncing</span>
                </>
              ) : (
                <>
                  <span
                    className={clsx(
                      styles.registryDot,
                      registrySource === 'open-vsx' && styles.registryDotLive,
                    )}
                    aria-hidden="true"
                  />
                  <span>{registrySource === 'open-vsx' ? 'open-vsx.org' : 'offline cache'}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {errorMessage ? (
          <div className={styles.cardDesc}>Registry note: {errorMessage} (showing cached &amp; built-in entries)</div>
        ) : null}

        <section className={styles.grid} aria-label="Available extensions">
          {visibleExtensions.map((item) => {
            const inst = installedMap.get(item.id);
            return (
              <article key={item.id} className={styles.card} data-extension-id={item.id}>
                <div>
                  <div className={styles.cardTop}>
                    <div
                      role="button"
                      tabIndex={0}
                      className={styles.cardIdentity}
                      aria-label={`Open ${item.display_name} details`}
                      onClick={() => void selectExtension(item.id, item)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          void selectExtension(item.id, item);
                        }
                      }}
                    >
                      <div className={styles.cardIconBox}>
                        <Icon name={resolveExtensionIcon(item)} size={18} />
                      </div>
                      <div>
                        <div className={styles.cardTitleLine}>
                          <h2 className={styles.cardTitle}>{item.display_name}</h2>
                          <span className={styles.versionMono}>v{item.version}</span>
                        </div>
                        <p className={styles.cardMeta}>
                          {item.namespace}
                          {item.download_count > 0 ? ` · ${formatInstalls(item.download_count)} installs` : ''}
                        </p>
                      </div>
                    </div>

                    <span
                      className={clsx(
                        styles.statusPill,
                        inst && styles.statusPillInstalled,
                        !inst && item.compatibility === 'theme-snippet' && styles.statusPillCompat,
                      )}
                    >
                      {inst ? (inst.enabled ? 'Installed' : 'Disabled') : item.verified ? 'Verified' : 'Open VSX'}
                    </span>
                  </div>

                  <p className={styles.cardDesc} style={{ marginTop: 10 }}>
                    {item.description}
                  </p>
                  <p className={styles.usageHint}>
                    {describeExtensionUsage(item, inst)}
                  </p>
                  <div className={styles.cardPreviewWrap}>
                    <ExtensionPreviewShot summary={item} installed={inst} mode="card" />
                  </div>
                  {inst && inst.themes.length > 1 ? (
                    <div className={styles.cardVariantsRow}>
                      {inst.themes.map((variant, idx) => (
                        <div
                          key={variant.id}
                          role="button"
                          tabIndex={0}
                          className={clsx(
                            styles.variantBtn,
                            activeVscodeThemeId === variant.id && styles.variantBtnActive,
                          )}
                          onClick={() => handleApplyTheme(inst, idx)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleApplyTheme(inst, idx);
                            }
                          }}
                        >
                          <span
                            className={styles.variantSwatch}
                            style={{ backgroundColor: variant.bg ?? 'var(--pn)' }}
                            aria-hidden="true"
                          />
                          <span>{variant.label}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className={styles.cardFooter}>
                  <div className={styles.capTags}>
                    <span className={styles.capTag}>{item.compatibility}</span>
                    {item.categories.slice(0, 1).map((c) => (
                      <span key={c} className={styles.capTag}>
                        {c}
                      </span>
                    ))}
                  </div>

                  <div className={styles.cardBtns}>
                    {inst ? (
                      <>
                        {inst.themes.length === 1 ? (
                          <Button size="sm" variant="primary" onPress={() => handleApplyTheme(inst, 0)}>
                            Apply theme
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          onPress={() => void toggleEnabled(inst.id)}
                        >
                          {inst.enabled ? 'Disable' : 'Enable'}
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        leftIcon="download"
                        isLoading={installingId === item.id}
                        onPress={() => void handleInstall(item)}
                      >
                        Install
                      </Button>
                    )}
                    <Button size="sm" onPress={() => void selectExtension(item.id, item)}>
                      Details
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      </main>

      <Modal
        isOpen={manifestModalOpen}
        onClose={() => setManifestModalOpen(false)}
        title="Install Sandboxed Extension from JSON Manifest"
        width={560}
        footer={
          <>
            <Button onPress={() => setManifestModalOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              onPress={() => {
                void installFromManifestJson(manifestInput).then((rec) => {
                  if (rec) {
                    setManifestModalOpen(false);
                    push({ title: `Installed ${rec.display_name}`, tone: 'success' });
                  } else {
                    push({
                      title: 'Invalid manifest',
                      description: useExtensionStore.getState().errorMessage ?? 'Check JSON schema',
                      tone: 'danger',
                    });
                  }
                });
              }}
            >
              Install
            </Button>
          </>
        }
      >
        <div className={styles.manifestNotice}>
          Review manifest permissions before installing. Worker extensions execute in an isolated
          Web Worker without network access.
          {manifestSha256 ? (
            <div className={styles.versionMono} style={{ marginTop: 4 }}>
              SHA-256: {manifestSha256.slice(0, 24)}…
            </div>
          ) : null}
        </div>
        <TextInputPrimitive
          multiline
          ariaLabel="Extension JSON manifest"
          className={styles.manifestTextarea}
          value={manifestInput}
          onChange={setManifestInput}
        />
      </Modal>
    </div>
  );
}

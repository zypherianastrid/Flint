import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { useTranslation } from 'react-i18next';
import {
  Button,
  ContextMenu,
  Icon,
  IconButton,
  Menu,
  Popover,
  Spinner,
  SplitHandle,
  SplitPane,
  SplitPanel,
  useToast,
  type MenuEntry,
  type TreeNode,
} from '../../ui';
import type { CommandPaletteItem } from '../../ui/CommandPalette/CommandPalette';
import { useTheme } from '../../themes';
import { COMMAND_REGISTRY } from '../../core/commands';
import {
  bindKeybindings,
  formatShortcutDisplay,
  getRecentCommandIds,
  recordRecentCommand,
  resolveEffectiveBindings,
} from '../../core/keybindings';
import { readConfigJson, writeConfigJson } from '../../core/ipc/configService';
import { loadSessionSnapshot, saveSessionSnapshot } from '../../core/config/sessionService';
import {
  createWorkspaceEntry,
  deleteWorkspaceEntry,
  fetchGitBranch,
  listWorkspaceDirectory,
  pickWorkspaceFolder,
  readVirtualWorkspaceFile,
  renameWorkspaceEntry,
  startWorkspaceWatch,
} from '../../core/ipc/workspaceService';
import {
  commands as ipcCommands,
  type HashAlgorithm,
  type WorkspaceEntry,
} from '../../core/ipc';
import {
  closeAppWindow,
  computeHashDigest,
  exportDocumentAsHtml,
  isTauriRuntime,
  minimizeAppWindow,
  pickAndOpenFile,
  readFileByPath,
  revealMainWindowAfterPaint,
  saveFileDocument,
  toggleMaximizeAppWindow,
} from '../../core/ipc/fileService';
import {
  convertCase,
  encodeDecodeText,
  formatCurrentTimestamp,
  formatDocumentText,
  removeDuplicateLines,
  removeEmptyLines,
  sortLines,
  trimTrailingWhitespace,
} from '../../core/text/textTools';
import { useEditorStore, type RecentFileEntry } from '../../stores/editorStore';
import { snippetMatchesLanguage, toVscodeThemeOverride, useExtensionStore } from '../../stores/extensionStore';
import { useExtHostStore } from '../../stores/extHostStore';
import { useLspStore } from '../../stores/lspStore';
import { useSearchStore } from '../../stores/searchStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useTrustStore } from '../../stores/trustStore';
import { runReplaceInFiles, startStreamingSearch } from '../../core/ipc/searchService';
import { computeBufferMatches, formatReplacementText, replaceAllInBuffer } from '../search/bufferSearch';
import { executeExtensionWorker, executePluginCommand } from '../../core/plugins';
import { middleTruncatePath } from '../../core/text/pathUtils';
import { BinaryInterstitial } from '../editor/BinaryInterstitial';
import { BreadcrumbBar } from '../editor/BreadcrumbBar';
import { formatBytes } from '../editor/formatUtils';
import type { SymbolCrumb } from '../editor/breadcrumbs';
import { CodeMirrorEditor, type CodeMirrorHandle } from '../editor/CodeMirrorEditor';
import {
  getLanguageDisplayName,
  replaceFilenameExtensionForLanguage,
} from '../editor/languages';
import { TabBar } from '../tabs/TabBar';
import { ActivityBar } from './ActivityBar';
import { BottomDock, type BottomTabKind } from './BottomDock';
import { ModalHost, type FsModalState } from './ModalHost';
import { ShellStatusBar } from './ShellStatusBar';
import { SidebarContainer } from './SidebarContainer';
import { TitleBar } from './TitleBar';
import { WelcomeView } from './WelcomeView';
import styles from './AppShell.module.css';

// [OPTIMASI-#5] Lazy-load heavy secondary & overlay panels to shrink initial startup bundle parse time.
const FindWidget = lazy(() =>
  import('../search/FindWidget').then((m) => ({ default: m.FindWidget })),
);
const UndoHistoryPanel = lazy(() =>
  import('../editor/UndoHistoryPanel').then((m) => ({ default: m.UndoHistoryPanel })),
);
const SettingsView = lazy(() =>
  import('../settings/SettingsView').then((m) => ({ default: m.SettingsView })),
);
const DiffViewer = lazy(() =>
  import('../diff/DiffViewer').then((m) => ({ default: m.DiffViewer })),
);
const MarkdownPreview = lazy(() =>
  import('../preview/MarkdownPreview').then((m) => ({ default: m.MarkdownPreview })),
);
const HexViewer = lazy(() =>
  import('../hex/HexViewer').then((m) => ({ default: m.HexViewer })),
);
const ExtensionStoreView = lazy(() =>
  import('../extensions/ExtensionStoreView').then((m) => ({ default: m.ExtensionStoreView })),
);

/** Main Flint desktop shell integrating custom titlebar, tabs, CodeMirror 6, and file I/O. */
export function AppShell() {
  const { t } = useTranslation();
  const { resolvedTheme, setTheme, setExtensionTheme, setAnimationSpeed, setReduceAnimations } = useTheme();
  const { push } = useToast();
  const editorRef = useRef<CodeMirrorHandle>(null);
  const installedExtensions = useExtensionStore((s) => s.installed);
  const activeVscodeThemeId = useExtensionStore((s) => s.activeVscodeThemeId);

  const {
    settings,
    keybindingOverrides,
    settingsOpen,
    settingsPath,
    keybindingsPath,
    hydrated,
    openSettings,
    closeSettings,
    updateSettings,
    applySettingsJson,
    applyKeybindingsJson,
    hydrateFromDisk,
    getSettingsJson,
    getKeybindingsJson,
  } = useSettingsStore();

  const {
    tabs,
    activeTabId,
    secondaryTabId,
    splitMode,
    focusedPane,
    diffTarget,
    workspaceRoot,
    sidebarVisible,
    historyPanelOpen,
    recentFiles,
    newTab,
    openDocument,
    replaceTabContentFromRead,
    setActiveTab,
    setSecondaryTab,
    setSplitMode,
    setFocusedPane,
    cloneActiveToSplit,
    setDiffTarget,
    setWorkspaceRoot,
    exportSessionSnapshot,
    hydrateSessionSnapshot,
    updateContent,
    markBufferDirtyMeta,
    markSaved,
    closeTab,
    closeOtherTabs,
    closeTabsToRight,
    closeSavedTabs,
    togglePin,
    reorderTabs,
    setTabLanguage,
    setTabEncoding,
    setTabEol,
    toggleTabOption,
    updateCursor,
    adjustZoom,
    toggleBookmark,
    restoreHistoryEntry,
    setSidebarVisible,
    setHistoryPanelOpen,
  } = useEditorStore();

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? null,
    [tabs, activeTabId],
  );
  const secondaryTab = useMemo(
    () => tabs.find((t) => t.id === secondaryTabId) ?? null,
    [tabs, secondaryTabId],
  );

  const [treeFilter, setTreeFilter] = useState('');
  const [workspaceEntries, setWorkspaceEntries] = useState<WorkspaceEntry[]>([]);
  const [expandedTreeIds, setExpandedTreeIds] = useState<string[]>(['open-buffers', 'workspace-root']);
  const [gitBranch, setGitBranch] = useState<string>('main');
  const [selectedTreeId, setSelectedTreeId] = useState<string | null>(null);
  const [fsModal, setFsModal] = useState<FsModalState>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [quickOpenOpen, setQuickOpenOpen] = useState(false);
  const [symbolBreadcrumbs, setSymbolBreadcrumbs] = useState<SymbolCrumb[]>([]);
  const [emmetWrapModalOpen, setEmmetWrapModalOpen] = useState(false);
  const [emmetWrapAbbr, setEmmetWrapAbbr] = useState('div.wrapper');
  const [recentCommandIds, setRecentCommandIds] = useState<string[]>(() => getRecentCommandIds());
  const [gotoOpen, setGotoOpen] = useState(false);
  const [gotoLineNum, setGotoLineNum] = useState(1);
  const [pendingCloseTabId, setPendingCloseTabId] = useState<string | null>(null);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);
  const [isReplacing, setIsReplacing] = useState(false);
  const treeContainerRef = useRef<HTMLDivElement>(null);
  const [treeHeight, setTreeHeight] = useState(520);
  const [hugeOffset, setHugeOffset] = useState(0);
  const [railMode, setRailMode] = useState<'explorer' | 'search' | 'diff' | 'extensions' | 'hex'>('explorer');
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [outputOpen, setOutputOpen] = useState(false);
  const [problemsOpen, setProblemsOpen] = useState(false);
  const [activeBottomTab, setActiveBottomTab] = useState<BottomTabKind>('terminal');
  const [outputLogs, setOutputLogs] = useState<string[]>([
    '[flint] CodeMirror 6 + Ripgrep + Native LSP + Web Worker sandbox ready',
  ]);
  const [markdownPreviewOpen, setMarkdownPreviewOpen] = useState(false);

  const trustedRoots = useTrustStore((s) => s.trustedRoots);
  const pendingTrustRoot = useTrustStore((s) => s.pendingPromptRoot);
  const isWorkspaceTrusted = useTrustStore((s) => s.isTrusted);
  const trustWorkspaceRoot = useTrustStore((s) => s.trustRoot);
  const clearTrustPrompt = useTrustStore((s) => s.clearPrompt);
  const requestTrustPrompt = useTrustStore((s) => s.requestTrust);

  const lspServers = useLspStore((s) => s.servers);
  const lspLogs = useLspStore((s) => s.logs);
  const lspDiagnosticsByKey = useLspStore((s) => s.diagnosticsByKey);
  const lspLocalDiagnosticsByTab = useLspStore((s) => s.localDiagnosticsByTab);
  const extHostStatus = useExtHostStore((s) => s.status);
  const extHostLogs = useExtHostStore((s) => s.logs);
  const extHostWebview = useExtHostStore((s) => s.activeWebview);
  const extHostStatusItems = useExtHostStore((s) => s.statusBarItems);
  const [hexState, setHexState] = useState<{ open: boolean; bytes: number[]; totalBytes: number }>({
    open: false,
    bytes: [],
    totalBytes: 0,
  });
  const cancelSearchRef = useRef<(() => Promise<void>) | null>(null);
  const sessionReadyRef = useRef(false);
  const saveSessionTimerRef = useRef<number | null>(null);
  const prevTabSnapshotRef = useRef({ activeTabId, count: tabs.length });

  const runWorkspaceAction = (action: () => void) => {
    if (useSettingsStore.getState().settingsOpen) {
      closeSettings();
    }
    action();
  };

  // Automatically close Settings whenever the active tab changes or a tab is created/opened while Settings is open.
  useEffect(() => {
    const prev = prevTabSnapshotRef.current;
    const tabChanged = activeTabId !== prev.activeTabId || tabs.length !== prev.count;
    prevTabSnapshotRef.current = { activeTabId, count: tabs.length };
    if (settingsOpen && tabChanged) {
      closeSettings();
    }
  }, [settingsOpen, activeTabId, tabs.length, closeSettings]);

  useEffect(() => {
    void hydrateFromDisk();
    let mounted = true;
    void loadSessionSnapshot().then((snapshot) => {
      if (!mounted) return;
      const cur = useEditorStore.getState();
      const canRestore =
        cur.tabs.length === 0 ||
        (cur.tabs.length === 1 && cur.tabs[0]?.id === 'initial-search-ts' && !cur.tabs[0].isDirty);
      if (snapshot && canRestore) {
        hydrateSessionSnapshot(snapshot);
      }
      sessionReadyRef.current = true;
    });
    const unsubSession = useEditorStore.subscribe((state, prevState) => {
      if (!sessionReadyRef.current) return;
      // Ignore pure cursor/selection updates so typing/navigation in huge files never serializes sessions
      const onlyMetaChanged =
        state.activeTabId === prevState.activeTabId &&
        state.secondaryTabId === prevState.secondaryTabId &&
        state.splitMode === prevState.splitMode &&
        state.sidebarVisible === prevState.sidebarVisible &&
        state.toolbarVisible === prevState.toolbarVisible &&
        state.workspaceRoot === prevState.workspaceRoot &&
        state.tabs.length === prevState.tabs.length &&
        state.tabs.every((t, i) => {
          const pt = prevState.tabs[i];
          return pt && t.id === pt.id && t.content === pt.content && t.isDirty === pt.isDirty && t.isPinned === pt.isPinned;
        });
      if (onlyMetaChanged) return;
      if (saveSessionTimerRef.current !== null) {
        window.clearTimeout(saveSessionTimerRef.current);
      }
      saveSessionTimerRef.current = window.setTimeout(() => {
        void saveSessionSnapshot(exportSessionSnapshot());
      }, 600);
    });
    // [OPTIMASI-#2] Flush Hot Exit session immediately before browser/window unload.
    const onBeforeUnload = () => {
      if (sessionReadyRef.current) {
        void saveSessionSnapshot(exportSessionSnapshot());
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    const openCliPaths = (paths: readonly string[]) => {
      for (const fp of paths) {
        void readFileByPath(fp)
          .then((doc) => {
            const title = fp.split(/[\\/]/).pop() || fp;
            openDocument({
              path: doc.path,
              title,
              content: doc.content,
              encoding: doc.encoding,
              eol: doc.eol,
              sizeBytes: doc.size_bytes,
              isHugeFile: doc.is_huge_file,
              isBinary: doc.is_binary,
            });
          })
          .catch(() => {});
      }
    };

    let unlistenOpenPaths: (() => void) | null = null;
    if (isTauriRuntime()) {
      // [QW-#2] Open cold-start CLI arguments passed on launch, then subscribe for subsequent instances.
      void ipcCommands.getStartupPaths().then((res) => {
        if (res.status === 'ok' && res.data.length > 0) {
          openCliPaths(res.data);
        }
      });
      void listen<string[]>('app:open-paths', (ev) => {
        openCliPaths(ev.payload);
      }).then((fn) => {
        unlistenOpenPaths = fn;
      });
    }

    return () => {
      mounted = false;
      unsubSession();
      window.removeEventListener('beforeunload', onBeforeUnload);
      unlistenOpenPaths?.();
      if (saveSessionTimerRef.current !== null) {
        window.clearTimeout(saveSessionTimerRef.current);
      }
    };
  }, [hydrateFromDisk, hydrateSessionSnapshot, exportSessionSnapshot, openDocument]);

  useEffect(() => {
    if (!hydrated) return;
    if (!useExtensionStore.getState().activeVscodeThemeId) {
      setTheme(settings.theme);
    }
    setAnimationSpeed(settings.animationSpeed);
    setReduceAnimations(settings.reduceAnimations);
    revealMainWindowAfterPaint();
  }, [
    hydrated,
    settings.theme,
    settings.animationSpeed,
    settings.reduceAnimations,
    setTheme,
    setAnimationSpeed,
    setReduceAnimations,
  ]);

  useEffect(() => {
    void useExtensionStore.getState().hydrateInstalled();
    void useLspStore.getState().detectServers();
    void useExtHostStore.getState().refreshStatus();

    if (!isTauriRuntime()) return;
    let unlistenDiags: (() => void) | null = null;
    let unlistenLogs: (() => void) | null = null;
    let unlistenExtMsg: (() => void) | null = null;
    let unlistenExtLog: (() => void) | null = null;
    let unlistenExtDiags: (() => void) | null = null;
    let unlistenExtEdit: (() => void) | null = null;
    let unlistenExtWebview: (() => void) | null = null;
    let unlistenExtStatus: (() => void) | null = null;

    void listen<{ language_id: string; uri: string; diagnostics: Array<{
      start_line: number;
      start_col: number;
      end_line: number;
      end_col: number;
      severity: string;
      message: string;
      source: string;
    }> }>('lsp:diagnostics', (ev) => {
      useLspStore.getState().setServerDiagnostics(ev.payload.uri, ev.payload.diagnostics);
    }).then((fn) => {
      unlistenDiags = fn;
    });

    void listen<{ language_id: string; level: string; message: string }>('lsp:log', (ev) => {
      useLspStore.getState().pushLog(`[lsp:${ev.payload.language_id}] ${ev.payload.message}`);
    }).then((fn) => {
      unlistenLogs = fn;
    });

    void listen<{ level: string; message: string; extension_id: string }>('ext-host:message', (ev) => {
      const tone = ev.payload.level === 'danger' ? 'danger' : ev.payload.level === 'warning' ? 'warning' : 'info';
      push({ title: ev.payload.extension_id, description: ev.payload.message, tone });
    }).then((fn) => {
      unlistenExtMsg = fn;
    });

    void listen<{ extension_id: string; message: string }>('ext-host:log', (ev) => {
      useExtHostStore.getState().pushLog(`[ext:${ev.payload.extension_id}] ${ev.payload.message}`);
    }).then((fn) => {
      unlistenExtLog = fn;
    });

    void listen<{ language_id: string; uri: string; diagnostics: Array<{
      start_line: number;
      start_col: number;
      end_line: number;
      end_col: number;
      severity: string;
      message: string;
      source: string;
    }> }>('ext-host:diagnostics', (ev) => {
      useLspStore.getState().setServerDiagnostics(ev.payload.uri, ev.payload.diagnostics);
    }).then((fn) => {
      unlistenExtDiags = fn;
    });

    void listen<{ uri: string; new_text: string }>('ext-host:edit', (ev) => {
      const targetKey = ev.payload.uri.replace(/^file:\/\/\/?/i, '').replace(/\\/g, '/').toLowerCase();
      const matchTab = useEditorStore
        .getState()
        .tabs.find((t) => t.path && t.path.replace(/\\/g, '/').toLowerCase() === targetKey);
      if (matchTab) {
        updateContent(matchTab.id, ev.payload.new_text, 'Extension Host Edit');
      }
    }).then((fn) => {
      unlistenExtEdit = fn;
    });

    void listen<{ id: string; view_type: string; title: string; html: string }>('ext-host:webview', (ev) => {
      useExtHostStore.getState().setActiveWebview({
        id: ev.payload.id,
        viewType: ev.payload.view_type,
        title: ev.payload.title,
        html: ev.payload.html,
      });
    }).then((fn) => {
      unlistenExtWebview = fn;
    });

    void listen<{ id: string; text: string | null; tooltip: string | null; command: string | null; visible: boolean }>(
      'ext-host:status-bar',
      (ev) => {
        useExtHostStore.getState().updateStatusBarItem(ev.payload);
      },
    ).then((fn) => {
      unlistenExtStatus = fn;
    });

    return () => {
      unlistenDiags?.();
      unlistenLogs?.();
      unlistenExtMsg?.();
      unlistenExtLog?.();
      unlistenExtDiags?.();
      unlistenExtEdit?.();
      unlistenExtWebview?.();
      unlistenExtStatus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Activate installed JS/TS VS Code extensions only after Workspace Trust is confirmed
  useEffect(() => {
    if (!isTauriRuntime()) return;
    if (!isWorkspaceTrusted(workspaceRoot)) {
      if (workspaceRoot && workspaceRoot !== 'flint') {
        requestTrustPrompt(workspaceRoot);
      }
      return;
    }
    void useExtHostStore.getState().activateExtensions(installedExtensions, workspaceRoot || null);
  }, [installedExtensions, workspaceRoot, trustedRoots, isWorkspaceTrusted, requestTrustPrompt]);

  // Debounced local syntax + LSP + Extension Host document sync whenever active buffer changes
  useEffect(() => {
    if (!activeTab) return;
    const lsp = useLspStore.getState();
    const timer = window.setTimeout(() => {
      void lsp.syncDocument(
        activeTab.language,
        activeTab.path,
        activeTab.id,
        activeTab.content,
        'change',
      );
      void useExtHostStore
        .getState()
        .syncDocument(activeTab.path, activeTab.language, activeTab.id, activeTab.content);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [activeTab?.id, activeTab?.language, activeTab?.path, activeTab?.content]);

  // Auto-start detected native LSP server when switching to an open file
  useEffect(() => {
    if (!activeTab?.path || !isTauriRuntime()) return;
    const match = lspServers.find(
      (s) =>
        s.available &&
        !s.running &&
        (s.language_id === activeTab.language ||
          (activeTab.language === 'tsx' && s.language_id === 'typescript') ||
          (activeTab.language === 'jsx' && s.language_id === 'javascript')),
    );
    if (match) {
      void useLspStore
        .getState()
        .startServer(activeTab.language, workspaceRoot || null)
        .then((started) => {
          if (started && activeTab.path) {
            void useLspStore
              .getState()
              .syncDocument(activeTab.language, activeTab.path, activeTab.id, activeTab.content, 'open');
          }
        });
    }
  }, [activeTab?.id, activeTab?.language, activeTab?.path, lspServers, workspaceRoot]);

  const activeDiagnostics = useMemo(() => {
    if (!activeTab) return [];
    return useLspStore.getState().getDiagnosticsForTab(activeTab.id, activeTab.path);
  }, [activeTab, lspDiagnosticsByKey, lspLocalDiagnosticsByTab]);

  const problemCounts = useMemo(() => {
    let errors = 0;
    let warnings = 0;
    for (const d of activeDiagnostics) {
      if (d.severity === 'error') errors += 1;
      else if (d.severity === 'warning') warnings += 1;
    }
    return { errors, warnings };
  }, [activeDiagnostics]);

  useEffect(() => {
    if (!activeVscodeThemeId) {
      setExtensionTheme(null);
      return;
    }
    const found = installedExtensions
      .filter((ext) => ext.enabled)
      .flatMap((ext) => ext.themes)
      .find((t) => t.id === activeVscodeThemeId);
    if (found) {
      setExtensionTheme(toVscodeThemeOverride(found));
    }
  }, [activeVscodeThemeId, installedExtensions, setExtensionTheme]);

  const activeLanguageSnippets = useMemo(() => {
    if (!activeTab) return [];
    return installedExtensions
      .filter((ext) => ext.enabled)
      .flatMap((ext) => ext.snippets)
      .filter((snip) => snippetMatchesLanguage(snip.language, activeTab.language));
  }, [installedExtensions, activeTab]);

  const searchState = useSearchStore();

  const pendingCloseTab = useMemo(
    () => tabs.find((t) => t.id === pendingCloseTabId) ?? null,
    [tabs, pendingCloseTabId],
  );

  // [OPTIMASI-#4] Skip buffer regex scan on every keystroke while FindWidget is closed.
  const bufferSearch = useMemo(() => {
    if (!activeTab || !searchState.findOpen || !searchState.query) {
      return { matches: [], error: null };
    }
    return computeBufferMatches(activeTab.content, {
      query: searchState.query,
      regex: searchState.regex,
      matchCase: searchState.matchCase,
      wholeWord: searchState.wholeWord,
      multiline: searchState.multiline,
      extendedEscapes: searchState.extendedEscapes,
    });
  }, [
    activeTab,
    searchState.findOpen,
    searchState.query,
    searchState.regex,
    searchState.matchCase,
    searchState.wholeWord,
    searchState.multiline,
    searchState.extendedEscapes,
  ]);

  useEffect(() => {
    if (!editorRef.current) return;
    if (searchState.findOpen && searchState.markAll && bufferSearch.matches.length > 0) {
      editorRef.current.setSearchHighlights(bufferSearch.matches, searchState.activeMatchIndex);
    } else {
      editorRef.current.setSearchHighlights([], -1);
    }
  }, [searchState.findOpen, searchState.markAll, searchState.activeMatchIndex, bufferSearch.matches]);

  const jumpToMatchIndex = (idx: number) => {
    if (bufferSearch.matches.length === 0) return;
    const wrapped =
      ((idx % bufferSearch.matches.length) + bufferSearch.matches.length) %
      bufferSearch.matches.length;
    searchState.setActiveMatchIndex(wrapped);
    const match = bufferSearch.matches[wrapped];
    if (match) {
      editorRef.current?.selectRange(match.from, match.to);
    }
  };

  const handleReplaceOne = () => {
    if (!activeTab || !editorRef.current || bufferSearch.matches.length === 0) return;
    const idx = Math.min(searchState.activeMatchIndex, bufferSearch.matches.length - 1);
    const target = bufferSearch.matches[idx];
    if (!target) return;
    const nextStr = formatReplacementText(
      target.text,
      searchState.replacement,
      {
        query: searchState.query,
        regex: searchState.regex,
        matchCase: searchState.matchCase,
        wholeWord: searchState.wholeWord,
        multiline: searchState.multiline,
        extendedEscapes: searchState.extendedEscapes,
      },
      searchState.preserveCase,
    );
    editorRef.current.replaceRange(target.from, target.to, nextStr);
  };

  const handleReplaceAllBuffer = () => {
    if (!activeTab) return;
    const out = replaceAllInBuffer(
      activeTab.content,
      searchState.replacement,
      {
        query: searchState.query,
        regex: searchState.regex,
        matchCase: searchState.matchCase,
        wholeWord: searchState.wholeWord,
        multiline: searchState.multiline,
        extendedEscapes: searchState.extendedEscapes,
      },
      searchState.preserveCase,
    );
    if (out.error) {
      push({ title: 'Replace failed', description: out.error, tone: 'danger' });
      return;
    }
    if (out.count > 0) {
      updateContent(activeTab.id, out.nextText, `Replace All (${out.count})`);
      push({ title: `Replaced ${out.count} matches`, tone: 'success' });
    }
  };

  const handleRunWorkspaceSearch = async (quiet = false) => {
    const cur = useSearchStore.getState();
    if (!cur.query.trim()) {
      if (!quiet) push({ title: 'Enter a search query first', tone: 'info' });
      return;
    }
    try {
      const handle = await startStreamingSearch({
        query: cur.query,
        regex: cur.regex,
        matchCase: cur.matchCase,
        wholeWord: cur.wholeWord,
        multiline: cur.multiline,
        extendedEscapes: cur.extendedEscapes,
        scope: cur.scope,
        activeTab,
        tabs,
        folderPath: cur.folderPath,
        includeGlobs: cur.includeGlobs,
        excludeGlobs: cur.excludeGlobs,
        callbacks: {
          onStart: (id) => useSearchStore.getState().startStream(id, cur.query),
          onHits: (hits) => useSearchStore.getState().appendHits(hits),
          onProgress: (prog) => useSearchStore.getState().updateProgress(prog),
          onDone: (sum) => useSearchStore.getState().finishStream(sum),
        },
      });
      cancelSearchRef.current = handle.cancel;
      await handle.completion;
    } catch (err) {
      useSearchStore.getState().finishStream({
        search_id: useSearchStore.getState().activeSearchId ?? '',
        total_matches: 0,
        files_matched: 0,
        files_scanned: 0,
        elapsed_ms: 0,
        cancelled: false,
      });
      push({
        title: 'Search error',
        description: err instanceof Error ? err.message : String(err),
        tone: 'danger',
      });
    }
  };

  useEffect(() => {
    const el = treeContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const next = Math.floor(el.getBoundingClientRect().height);
      if (next > 0) setTreeHeight(next);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sidebarVisible, settingsOpen]);

  const handleReplaceInFiles = async () => {
    if (!searchState.query.trim() || isReplacing) return;
    setIsReplacing(true);
    try {
      const res = await runReplaceInFiles({
        query: searchState.query,
        replacement: searchState.replacement,
        regex: searchState.regex,
        matchCase: searchState.matchCase,
        wholeWord: searchState.wholeWord,
        multiline: searchState.multiline,
        extendedEscapes: searchState.extendedEscapes,
        preserveCase: searchState.preserveCase,
        scope: searchState.scope,
        activeTab,
        tabs,
        folderPath: searchState.folderPath,
        includeGlobs: searchState.includeGlobs,
        excludeGlobs: searchState.excludeGlobs,
        updateOpenTabContent: (id, nextText) => updateContent(id, nextText, 'Replace in Files'),
      });
      if (res.replacements_made === 0) {
        push({ title: 'No matches found to replace', tone: 'info' });
      } else {
        push({
          title: `Replaced ${res.replacements_made} matches in ${res.files_modified} files`,
          tone: 'success',
        });
      }
    } catch (err) {
      push({
        title: 'Replace in files failed',
        description: err instanceof Error ? err.message : String(err),
        tone: 'danger',
      });
    } finally {
      setIsReplacing(false);
      setConfirmReplaceOpen(false);
    }
  };

  const handleJumpToHit = async (filePath: string, line: number, column: number) => {
    const existing = tabs.find((t) => t.path === filePath || t.id === filePath || t.title === filePath);
    if (existing) {
      setActiveTab(existing.id);
      window.setTimeout(() => editorRef.current?.gotoLine(line, column), 30);
      return;
    }
    try {
      const doc = await readFileByPath(filePath);
      const parts = doc.path.split(/[\\/]/);
      const title = parts[parts.length - 1] || doc.path;
      openDocument({
        path: doc.path,
        title,
        content: doc.content,
        encoding: doc.encoding,
        eol: doc.eol,
        sizeBytes: doc.size_bytes,
        isHugeFile: doc.is_huge_file,
        isBinary: doc.is_binary,
      });
      window.setTimeout(() => editorRef.current?.gotoLine(line, column), 40);
    } catch (err) {
      push({
        title: 'Failed to jump to file',
        description: err instanceof Error ? err.message : String(err),
        tone: 'danger',
      });
    }
  };

  const refreshWorkspace = async (rootOverride?: string | null) => {
    const root = rootOverride ?? workspaceRoot;
    if (!root || (isTauriRuntime() && root === 'flint')) {
      setWorkspaceEntries([]);
      return;
    }
    try {
      const [entries, branch] = await Promise.all([
        listWorkspaceDirectory(root, 4),
        fetchGitBranch(root),
      ]);
      setWorkspaceEntries(entries);
      if (branch) setGitBranch(branch);
      const topFolders = entries.filter((e) => e.is_dir && e.depth === 1).map((e) => `fs:${e.path}`);
      setExpandedTreeIds((prev) => Array.from(new Set([...prev, 'open-buffers', 'workspace-root', ...topFolders])));
    } catch {
      setWorkspaceEntries([]);
    }
  };

  useEffect(() => {
    void refreshWorkspace(workspaceRoot);
    if (!workspaceRoot || (isTauriRuntime() && workspaceRoot === 'flint')) return;
    let stopWatch: (() => void) | null = null;
    void startWorkspaceWatch(workspaceRoot, () => {
      void refreshWorkspace(workspaceRoot);
    }).then((stop) => {
      stopWatch = stop;
    });
    return () => {
      stopWatch?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceRoot]);

  const handleOpenFolder = async () => {
    const picked = await pickWorkspaceFolder();
    if (!picked) return;
    setWorkspaceRoot(picked);
    if (isTauriRuntime() && picked !== 'flint' && !isWorkspaceTrusted(picked)) {
      requestTrustPrompt(picked);
    }
    push({ title: `Workspace: ${picked}`, tone: 'info' });
  };

  const openFileFromWorkspaceOrDisk = async (fsPath: string, titleOverride?: string) => {
    const existing = tabs.find((t) => t.path === fsPath);
    if (existing) {
      setActiveTab(existing.id);
      closeSettings();
      setDiffTarget(null);
      return;
    }
    const displayName = titleOverride || fsPath.split(/[\\/]/).pop() || fsPath;
    const virtualContent = readVirtualWorkspaceFile(fsPath);
    if (virtualContent !== null) {
      openDocument({
        path: fsPath,
        title: displayName,
        content: virtualContent,
        encoding: 'utf8',
        eol: 'LF',
        sizeBytes: new TextEncoder().encode(virtualContent).byteLength,
        isHugeFile: false,
      });
      closeSettings();
      setDiffTarget(null);
      return;
    }
    try {
      const doc = await readFileByPath(fsPath);
      openDocument({
        path: doc.path,
        title: displayName,
        content: doc.content,
        encoding: doc.encoding,
        eol: doc.eol,
        sizeBytes: doc.size_bytes,
        isHugeFile: doc.is_huge_file,
        isBinary: doc.is_binary,
      });
      closeSettings();
      setDiffTarget(null);
    } catch (err) {
      push({
        title: 'Failed to open file',
        description: err instanceof Error ? err.message : String(err),
        tone: 'danger',
      });
    }
  };

  const handleSelectTreeNode = async (nodeId: string) => {
    setSelectedTreeId(nodeId);
    if (!nodeId.startsWith('fs:')) {
      setActiveTab(nodeId);
      closeSettings();
      setDiffTarget(null);
      return;
    }
    const fsPath = nodeId.slice(3);
    const entry = workspaceEntries.find((e) => e.path === fsPath);
    if (!entry || entry.is_dir) return;
    await openFileFromWorkspaceOrDisk(fsPath, entry.name);
  };

  const handleChangeTabLanguage = async (tabId: string, langId: string) => {
    const tab = tabs.find((t) => t.id === tabId);
    if (!tab) return;
    const nextTitle = replaceFilenameExtensionForLanguage(tab.title, langId);
    if (tab.path && nextTitle !== tab.title) {
      const parent = tab.path.replace(/[\\/][^\\/]+$/, '');
      const sep = tab.path.includes('\\') ? '\\' : '/';
      const nextPath = parent && parent !== tab.path ? `${parent}${sep}${nextTitle}` : nextTitle;
      try {
        await renameWorkspaceEntry(tab.path, nextPath);
        setTabLanguage(tab.id, langId, { title: nextTitle, path: nextPath });
        if (selectedTreeId === `fs:${tab.path}`) {
          setSelectedTreeId(`fs:${nextPath}`);
        }
        if (workspaceRoot) {
          void refreshWorkspace(workspaceRoot);
        }
        return;
      } catch (err) {
        setTabLanguage(tab.id, langId, { title: nextTitle });
        if (err instanceof Error && !/does not exist/i.test(err.message)) {
          push({
            title: 'Extension updated in editor',
            description: err.message,
            tone: 'warning',
          });
        }
        return;
      }
    }
    setTabLanguage(tab.id, langId, { title: nextTitle });
  };

  const explorerNodes: TreeNode[] = useMemo(() => {
    const bufferNodes: TreeNode[] = tabs.map((t) => ({
      id: t.id,
      name: t.title,
      kind: 'file',
      accentDot: t.isDirty ? 'var(--ember, var(--ac))' : undefined,
    }));
    const q = treeFilter.trim().toLowerCase();
    const filteredBuffers = q
      ? bufferNodes.filter((n) => n.name.toLowerCase().includes(q))
      : bufferNodes;

    const buildFsTree = (): TreeNode[] => {
      if (!workspaceRoot) return [];
      const matchingEntries = q
        ? workspaceEntries.filter((e) => e.name.toLowerCase().includes(q))
        : workspaceEntries;
      if (q) {
        return matchingEntries
          .filter((e) => !e.is_dir)
          .map((e) => ({
            id: `fs:${e.path}`,
            name: e.name,
            kind: 'file' as const,
          }));
      }
      const nodeMap = new Map<string, TreeNode & { children?: TreeNode[] }>();
      for (const e of matchingEntries) {
        nodeMap.set(e.path, {
          id: `fs:${e.path}`,
          name: e.name,
          kind: e.is_dir ? 'folder' : 'file',
          children: e.is_dir ? [] : undefined,
        });
      }
      const roots: TreeNode[] = [];
      for (const e of matchingEntries) {
        const node = nodeMap.get(e.path)!;
        const parent = nodeMap.get(e.parent_path);
        if (parent && parent.children) {
          parent.children.push(node);
        } else {
          roots.push(node);
        }
      }
      return roots;
    };

    const result: TreeNode[] = [
      {
        id: 'open-buffers',
        name: `${t('explorer.openBuffers')} (${filteredBuffers.length})`,
        kind: 'folder',
        children: filteredBuffers,
      },
    ];
    if (workspaceRoot) {
      const wsName = workspaceRoot.split(/[\\/]/).pop() || workspaceRoot;
      result.push({
        id: 'workspace-root',
        name: wsName,
        kind: 'folder',
        children: buildFsTree(),
      });
    }
    return result;
  }, [tabs, treeFilter, workspaceRoot, workspaceEntries]);

  const handleOpenFile = async () => {
    try {
      const result = await pickAndOpenFile();
      if (!result) return;
      const parts = result.path.split(/[\\/]/);
      const title = parts[parts.length - 1] || result.path;
      openDocument({
        path: result.path,
        title,
        content: result.content,
        encoding: result.encoding,
        eol: result.eol,
        sizeBytes: result.size_bytes,
        isHugeFile: result.is_huge_file,
        isBinary: result.is_binary,
      });
      setHugeOffset(0);
      push({ title: `Opened ${title}`, tone: 'success' });
    } catch (err) {
      push({
        title: 'Failed to open file',
        description: err instanceof Error ? err.message : String(err),
        tone: 'danger',
      });
    }
  };

  const handleOpenRecent = async (entry: RecentFileEntry) => {
    try {
      const result = await readFileByPath(entry.path);
      openDocument({
        path: result.path,
        title: entry.title,
        content: result.content,
        encoding: result.encoding,
        eol: result.eol,
        sizeBytes: result.size_bytes,
        isHugeFile: result.is_huge_file,
        isBinary: result.is_binary,
      });
    } catch {
      newTab({ title: entry.title, path: entry.path, content: `// Opened ${entry.path}\n` });
    }
  };

  const handleOpenConfigFile = async (kind: 'settings' | 'keybindings') => {
    const fileTitle = kind === 'settings' ? 'settings.json' : 'keybindings.json';
    const targetPath = kind === 'settings' ? settingsPath : keybindingsPath;
    const existing = tabs.find((t) => t.path === targetPath || t.title === fileTitle);
    if (existing) {
      setActiveTab(existing.id);
      closeSettings();
      return;
    }
    const disk = await readConfigJson(kind);
    const content =
      disk.exists && disk.content.trim()
        ? disk.content
        : kind === 'settings'
          ? getSettingsJson()
          : getKeybindingsJson();
    openDocument({
      path: disk.path || targetPath,
      title: fileTitle,
      content,
      encoding: 'utf8',
      eol: 'LF',
      sizeBytes: content.length,
      isHugeFile: false,
    });
    closeSettings();
  };

  const handleSaveTab = async (tabId: string, forceSaveAs = false, silent = false): Promise<boolean> => {
    if (tabId === activeTabId) {
      editorRef.current?.flushContent();
    }
    const tab = useEditorStore.getState().tabs.find((t) => t.id === tabId);
    if (!tab) return false;
    if (tab.isHugeFile) {
      if (!silent) push({ title: 'Huge file mode is read-only', tone: 'warning' });
      return false;
    }
    const isSettingsTab = !forceSaveAs && (tab.title === 'settings.json' || tab.path === settingsPath);
    const isKeybindingsTab =
      !forceSaveAs && (tab.title === 'keybindings.json' || tab.path === keybindingsPath);
    if (isSettingsTab || isKeybindingsTab) {
      const validation = isSettingsTab
        ? applySettingsJson(tab.content)
        : applyKeybindingsJson(tab.content);
      if (!validation.ok) {
        if (!silent) {
          push({
            title: `Invalid ${tab.title}`,
            description: validation.error,
            tone: 'danger',
          });
        }
        return false;
      }
      try {
        const writtenPath = await writeConfigJson(isSettingsTab ? 'settings' : 'keybindings', tab.content);
        markSaved(tab.id, writtenPath, tab.title, tab.content);
        if (!silent) push({ title: `Applied ${tab.title}`, tone: 'success' });
        return true;
      } catch (err) {
        if (!silent) {
          push({
            title: 'Save failed',
            description: err instanceof Error ? err.message : String(err),
            tone: 'danger',
          });
        }
        return false;
      }
    }
    try {
      const saved = await saveFileDocument({
        path: tab.path,
        suggestedName: tab.title,
        content: tab.content,
        encoding: tab.encoding,
        eol: tab.eol,
        forceSaveAs,
      });
      if (!saved) return false;
      markSaved(tab.id, saved.path, saved.title, tab.content);
      if (!silent) push({ title: `Saved ${saved.title}`, tone: 'success' });
      return true;
    } catch (err) {
      if (!silent) {
        push({
          title: 'Save failed',
          description: err instanceof Error ? err.message : String(err),
          tone: 'danger',
        });
      }
      return false;
    }
  };

  // [QW-#6] Auto-save dirty path-backed files after idle delay and on window blur.
  useEffect(() => {
    if (!settings.autoSave) return;
    let timer: number | null = null;
    if (activeTab && activeTab.isDirty && activeTab.path && !activeTab.isHugeFile) {
      timer = window.setTimeout(() => {
        void handleSaveTab(activeTab.id, false, true);
      }, 1200);
    }
    const onBlur = () => {
      for (const tab of useEditorStore.getState().tabs) {
        if (tab.isDirty && tab.path && !tab.isHugeFile) {
          void handleSaveTab(tab.id, false, true);
        }
      }
    };
    window.addEventListener('blur', onBlur);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      window.removeEventListener('blur', onBlur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.autoSave, activeTab?.id, activeTab?.isDirty, activeTab?.content]);

  const handleRequestClose = (id: string) => {
    const tab = tabs.find((t) => t.id === id);
    if (!tab) return;
    if (tab.isDirty) {
      setPendingCloseTabId(id);
      return;
    }
    closeTab(id);
  };

  const applyTransform = (label: string, fn: (input: string) => string) => {
    if (!activeTab || !editorRef.current) return;
    try {
      const { text } = editorRef.current.getSelectionOrAll();
      const next = fn(text);
      editorRef.current.replaceSelectionOrAll(next);
      updateContent(activeTab.id, editorRef.current.getSelectionOrAll().hasSelection ? activeTab.content : next, label);
      push({ title: label, tone: 'info' });
    } catch (err) {
      push({
        title: `${label} failed`,
        description: err instanceof Error ? err.message : String(err),
        tone: 'danger',
      });
    } finally {
      editorRef.current?.focus();
    }
  };

  const applyHash = async (algo: HashAlgorithm) => {
    if (!activeTab || !editorRef.current) return;
    try {
      const { text } = editorRef.current.getSelectionOrAll();
      const digest = await computeHashDigest(algo, text);
      editorRef.current.insertText(digest);
      push({ title: `${algo.toUpperCase()} digest inserted`, tone: 'success' });
    } catch (err) {
      push({
        title: 'Hash failed',
        description: err instanceof Error ? err.message : String(err),
        tone: 'danger',
      });
    } finally {
      editorRef.current?.focus();
    }
  };

  const effectiveBindings = useMemo(
    () => resolveEffectiveBindings(COMMAND_REGISTRY, keybindingOverrides),
    [keybindingOverrides],
  );

  const handleCompareSaved = () => {
    editorRef.current?.flushContent();
    const curTab = useEditorStore.getState().tabs.find((t) => t.id === activeTabId);
    if (!curTab) return;
    setHexState({ open: false, bytes: [], totalBytes: 0 });
    setDiffTarget({
      leftLabel: `${curTab.title} (saved)`,
      rightLabel: curTab.title,
      leftText: curTab.savedContent,
      rightText: curTab.content,
    });
  };

  const handleCompareTabs = () => {
    if (!activeTab) return;
    const other = secondaryTab && secondaryTab.id !== activeTab.id
      ? secondaryTab
      : tabs.find((t) => t.id !== activeTab.id) ?? activeTab;
    setHexState({ open: false, bytes: [], totalBytes: 0 });
    setDiffTarget({
      leftLabel: activeTab.title,
      rightLabel: other.id === activeTab.id ? `${other.title} (saved)` : other.title,
      leftText: other.id === activeTab.id ? activeTab.savedContent : activeTab.content,
      rightText: other.content,
    });
  };

  const handleOpenBinaryAsText = async (tabId: string, filePath: string | null) => {
    if (!filePath) return;
    try {
      const doc = await readFileByPath(filePath, true);
      replaceTabContentFromRead(tabId, {
        content: doc.content,
        encoding: doc.encoding,
        eol: doc.eol,
        sizeBytes: doc.size_bytes,
        isHugeFile: doc.is_huge_file,
        isBinary: false,
      });
    } catch (err) {
      push({
        title: 'Failed to decode binary file as text',
        description: err instanceof Error ? err.message : String(err),
        tone: 'danger',
      });
    }
  };

  const handleToggleHexViewer = async (forceOpen = false, offsetBytes = 0) => {
    if (hexState.open && !forceOpen) {
      setHexState({ open: false, bytes: [], totalBytes: 0 });
      return;
    }
    if (!activeTab) return;
    if (activeTab.path) {
      const res = await ipcCommands.readFileBytes(activeTab.path, offsetBytes, 64 * 1024);
      if (res.status === 'ok') {
        setHexState({ open: true, bytes: res.data.bytes, totalBytes: res.data.total_bytes });
        return;
      }
    }
    const raw = Array.from(new TextEncoder().encode(activeTab.content));
    setHexState({ open: true, bytes: raw, totalBytes: raw.length });
  };

  const handleRunPlugin = async (pluginId: string, commandId: string, customManifestRaw?: string) => {
    const sampleText = editorRef.current?.getSelectionOrAll().text ?? activeTab?.content ?? '';
    let res;
    if (customManifestRaw) {
      try {
        res = await executeExtensionWorker(JSON.parse(customManifestRaw), commandId, sampleText, settings.pluginsEnabled);
      } catch (err) {
        res = { ok: false as const, error: err instanceof Error ? err.message : String(err) };
      }
    } else {
      res = await executePluginCommand(pluginId, commandId, sampleText, settings.pluginsEnabled);
    }
    if (!res.ok) {
      setOutputLogs((prev) => [...prev.slice(-49), `[worker:${pluginId}] error: ${res.error}`]);
      push({ title: 'Plugin error', description: res.error, tone: 'danger' });
      return;
    }
    if (res.replacementText !== undefined && activeTab && editorRef.current) {
      editorRef.current.replaceSelectionOrAll(res.replacementText);
      updateContent(
        activeTab.id,
        editorRef.current.getSelectionOrAll().hasSelection ? activeTab.content : res.replacementText,
        res.toastTitle,
      );
    }
    setOutputLogs((prev) => [
      ...prev.slice(-49),
      `[worker:${pluginId}] ${res.toastTitle}${res.toastDescription ? ` — ${res.toastDescription}` : ''}`,
    ]);
    push({ title: res.toastTitle, description: res.toastDescription, tone: 'success' });
  };

  const commandHandlers: Record<string, () => void> = {
    'file.new': () => newTab(),
    'file.open': () => void handleOpenFile(),
    'file.openFolder': () => void handleOpenFolder(),
    'file.save': () => activeTab && void handleSaveTab(activeTab.id),
    'file.saveAs': () => activeTab && void handleSaveTab(activeTab.id, true),
    'file.closeTab': () => activeTab && handleRequestClose(activeTab.id),
    'file.exportHtml': () => activeTab && void exportDocumentAsHtml(activeTab.title, activeTab.content),
    'edit.undo': () => {
      editorRef.current?.undo();
      editorRef.current?.focus();
    },
    'edit.redo': () => {
      editorRef.current?.redo();
      editorRef.current?.focus();
    },
    'edit.duplicateLine': () => {
      editorRef.current?.duplicateLine();
      editorRef.current?.focus();
    },
    'edit.deleteLine': () => {
      editorRef.current?.deleteLine();
      editorRef.current?.focus();
    },
    'edit.moveLineUp': () => {
      editorRef.current?.moveLineUp();
      editorRef.current?.focus();
    },
    'edit.moveLineDown': () => {
      editorRef.current?.moveLineDown();
      editorRef.current?.focus();
    },
    'line.sortAsc': () => applyTransform('Sort Ascending', (t) => sortLines(t, 'asc')),
    'line.sortDesc': () => applyTransform('Sort Descending', (t) => sortLines(t, 'desc')),
    'line.sortNumeric': () => applyTransform('Sort Numerically', (t) => sortLines(t, 'numeric')),
    'line.removeDuplicates': () => applyTransform('Remove Duplicates', removeDuplicateLines),
    'line.removeEmpty': () => applyTransform('Remove Empty Lines', removeEmptyLines),
    'line.trimTrailing': () => applyTransform('Trim Whitespace', trimTrailingWhitespace),
    'tools.upper': () => applyTransform('UPPERCASE', (t) => convertCase(t, 'upper')),
    'tools.lower': () => applyTransform('lowercase', (t) => convertCase(t, 'lower')),
    'tools.camel': () => applyTransform('camelCase', (t) => convertCase(t, 'camel')),
    'tools.snake': () => applyTransform('snake_case', (t) => convertCase(t, 'snake')),
    'tools.kebab': () => applyTransform('kebab-case', (t) => convertCase(t, 'kebab')),
    'tools.pascal': () => applyTransform('PascalCase', (t) => convertCase(t, 'pascal')),
    'tools.base64Encode': () => applyTransform('Base64 Encode', (t) => encodeDecodeText(t, 'base64-encode')),
    'tools.base64Decode': () => applyTransform('Base64 Decode', (t) => encodeDecodeText(t, 'base64-decode')),
    'tools.urlEncode': () => applyTransform('URL Encode', (t) => encodeDecodeText(t, 'url-encode')),
    'tools.urlDecode': () => applyTransform('URL Decode', (t) => encodeDecodeText(t, 'url-decode')),
    'tools.jsonPretty': () => applyTransform('Format JSON', (t) => formatDocumentText(t, 'json-pretty')),
    'tools.jsonMinify': () => applyTransform('Minify JSON', (t) => formatDocumentText(t, 'json-minify')),
    'tools.xmlPretty': () => applyTransform('Format XML/HTML', (t) => formatDocumentText(t, 'xml-pretty')),
    'tools.hashMd5': () => void applyHash('md5'),
    'tools.hashSha1': () => void applyHash('sha1'),
    'tools.hashSha256': () => void applyHash('sha256'),
    'tools.insertTimestamp': () => {
      editorRef.current?.insertText(formatCurrentTimestamp());
      editorRef.current?.focus();
    },
    'search.find': () => searchState.setFindOpen(true, false),
    'search.replace': () => searchState.setFindOpen(true, true),
    'search.findInFiles': () => {
      setRailMode('search');
      setSidebarVisible(true);
      searchState.setResultsPanelOpen(true, 'find_in_files');
      setActiveBottomTab('search');
    },
    'search.findNext': () => jumpToMatchIndex(searchState.activeMatchIndex + 1),
    'search.findPrev': () => jumpToMatchIndex(searchState.activeMatchIndex - 1),
    'navigation.quickOpen': () => setQuickOpenOpen(true),
    'navigation.gotoLine': () => setGotoOpen(true),
    'navigation.toggleBookmark': () => activeTab && toggleBookmark(activeTab.id, activeTab.cursorLine),
    'emmet.expand': () => {
      if (!activeTab) return;
      const expanded = editorRef.current?.runEmmet('expand');
      if (!expanded) {
        push({ title: 'No Emmet abbreviation at cursor', tone: 'info' });
      }
    },
    'emmet.enterMode': () => {
      if (activeTab) editorRef.current?.runEmmet('enterMode');
    },
    'emmet.wrap': () => {
      if (activeTab) setEmmetWrapModalOpen(true);
    },
    'emmet.balanceOut': () => {
      if (activeTab) editorRef.current?.runEmmet('balanceOut');
    },
    'emmet.splitJoinTag': () => {
      if (activeTab) editorRef.current?.runEmmet('splitJoinTag');
    },
    'emmet.removeTag': () => {
      if (activeTab) editorRef.current?.runEmmet('removeTag');
    },
    'emmet.matchPair': () => {
      if (activeTab) editorRef.current?.runEmmet('matchPair');
    },
    'emmet.evaluateMath': () => {
      if (activeTab) editorRef.current?.runEmmet('evaluateMath');
    },
    'view.commandPalette': () => setPaletteOpen(true),
    'view.toggleSidebar': () => setSidebarVisible(!sidebarVisible),
    'view.toggleWrap': () => activeTab && toggleTabOption(activeTab.id, 'wordWrap'),
    'view.toggleWhitespace': () => activeTab && toggleTabOption(activeTab.id, 'showWhitespace'),
    'view.toggleMinimap': () => activeTab && toggleTabOption(activeTab.id, 'showMinimap'),
    'view.toggleHistory': () => setHistoryPanelOpen(!historyPanelOpen),
    'view.zoomIn': () => activeTab && adjustZoom(activeTab.id, 10),
    'view.zoomOut': () => activeTab && adjustZoom(activeTab.id, -10),
    'view.zoomReset': () => activeTab && adjustZoom(activeTab.id, 100 - activeTab.zoomPct),
    'view.splitRight': () => setSplitMode('horizontal'),
    'view.splitDown': () => setSplitMode('vertical'),
    'view.cloneTabSplit': () => cloneActiveToSplit('horizontal'),
    'view.closeSplit': () => setSplitMode('none'),
    'diff.compareSaved': () => {
      setRailMode('diff');
      handleCompareSaved();
    },
    'diff.compareTabs': () => {
      setRailMode('diff');
      handleCompareTabs();
    },
    'view.toggleTerminal': () => {
      const next = !terminalOpen;
      setTerminalOpen(next);
      if (next) setActiveBottomTab('terminal');
    },
    'view.toggleMarkdownPreview': () => setMarkdownPreviewOpen(!markdownPreviewOpen),
    'view.toggleHexViewer': () => {
      setRailMode((prev) => (prev === 'hex' ? 'explorer' : 'hex'));
      void handleToggleHexViewer();
    },
    'view.openExtensions': () => {
      closeSettings();
      setRailMode('extensions');
    },
    'plugin.wordStats': () => void handleRunPlugin('flint.word-stats', 'countWords'),
    'plugin.reverseLines': () => void handleRunPlugin('flint.reverse-lines', 'reverseLines'),
    'settings.open': () => openSettings('appearance'),
    'settings.openKeybindings': () => openSettings('keybindings'),
    'settings.openJson': () => void handleOpenConfigFile('settings'),
  };

  const wrappedCommandHandlers: Record<string, () => void> = {};
  for (const [id, fn] of Object.entries(commandHandlers)) {
    const keepsSettings = id.startsWith('settings.') || id === 'view.commandPalette';
    wrappedCommandHandlers[id] = keepsSettings ? fn : () => runWorkspaceAction(fn);
  }

  const handlersRef = useRef(wrappedCommandHandlers);
  handlersRef.current = wrappedCommandHandlers;

  useEffect(() => {
    const wrappedHandlers: Record<string, () => void> = {};
    for (const binding of effectiveBindings.bindings) {
      wrappedHandlers[binding.command.id] = () => handlersRef.current[binding.command.id]?.();
    }
    return bindKeybindings(
      window,
      effectiveBindings.bindings.map((b) => ({ commandId: b.command.id, shortcut: b.shortcut })),
      wrappedHandlers,
    );
  }, [effectiveBindings]);

  const contextItems: MenuEntry[] = [
    { id: 'undo', label: 'Undo', shortcut: 'Ctrl Z', icon: 'undo', onSelect: () => editorRef.current?.undo() },
    { id: 'redo', label: 'Redo', shortcut: 'Ctrl Y', icon: 'redo', onSelect: () => editorRef.current?.redo() },
    { id: 'sep1', type: 'separator' },
    { id: 'dup', label: 'Duplicate Line', shortcut: 'Shift Alt ↓', onSelect: () => editorRef.current?.duplicateLine() },
    { id: 'del', label: 'Delete Line', shortcut: 'Ctrl Shift K', onSelect: () => editorRef.current?.deleteLine() },
    { id: 'sort-asc', label: 'Sort Lines Ascending', onSelect: () => applyTransform('Sort Ascending', (t) => sortLines(t, 'asc')) },
    { id: 'case-snake', label: 'Convert Case: snake_case', onSelect: () => applyTransform('Convert to snake_case', (t) => convertCase(t, 'snake')) },
    {
      id: 'bm',
      label: 'Toggle Bookmark',
      shortcut: 'Ctrl F2',
      icon: 'bookmark',
      onSelect: () => {
        if (activeTab) toggleBookmark(activeTab.id, activeTab.cursorLine);
      },
    },
    { id: 'split-right', label: 'Split Right', shortcut: 'Ctrl \\', onSelect: () => setSplitMode('horizontal') },
    { id: 'compare-saved', label: 'Compare with Saved', onSelect: () => handleCompareSaved() },
  ];

  const resolveFsBaseDir = (): string => {
    const root = workspaceRoot || 'flint';
    if (selectedTreeId?.startsWith('fs:')) {
      const p = selectedTreeId.slice(3);
      const entry = workspaceEntries.find((e) => e.path === p);
      if (entry) return entry.is_dir ? entry.path : entry.parent_path;
    }
    return root;
  };

  const explorerContextItems: MenuEntry[] = [
    {
      id: 'exp-new-file',
      label: 'New File…',
      icon: 'file-plus',
      onSelect: () => setFsModal({ kind: 'new_file', basePath: resolveFsBaseDir(), value: '' }),
    },
    {
      id: 'exp-new-folder',
      label: 'New Folder…',
      icon: 'folder-open',
      onSelect: () => setFsModal({ kind: 'new_folder', basePath: resolveFsBaseDir(), value: '' }),
    },
    {
      id: 'exp-rename',
      label: 'Rename…',
      isDisabled: !selectedTreeId?.startsWith('fs:'),
      onSelect: () => {
        if (!selectedTreeId?.startsWith('fs:')) return;
        const p = selectedTreeId.slice(3);
        const name = p.split(/[\\/]/).pop() ?? '';
        setFsModal({ kind: 'rename', basePath: p, value: name });
      },
    },
    {
      id: 'exp-trash',
      label: 'Delete (Move to Trash)',
      icon: 'trash',
      isDisabled: !selectedTreeId?.startsWith('fs:'),
      onSelect: () => {
        if (!selectedTreeId?.startsWith('fs:')) return;
        const p = selectedTreeId.slice(3);
        void deleteWorkspaceEntry(p)
          .then(() => {
            push({ title: 'Moved to Trash', description: p, tone: 'info' });
            void refreshWorkspace();
          })
          .catch((err) =>
            push({
              title: 'Delete failed',
              description: err instanceof Error ? err.message : String(err),
              tone: 'danger',
            }),
          );
      },
    },
    { id: 'sep-exp1', type: 'separator' },
    { id: 'exp-open-folder', label: 'Open Folder…', onSelect: () => void handleOpenFolder() },
  ];

  // [OPTIMASI-#9] Synchronize dynamic user shortcut lookup cleanly across UI controls.
  const shortcutFor = (cmdId: string): string | undefined => {
    const raw = effectiveBindings.bindings.find((b) => b.command.id === cmdId)?.shortcut;
    return raw ? formatShortcutDisplay(raw) : undefined;
  };

  const paletteCommands: CommandPaletteItem[] = useMemo(() => {
    const base = effectiveBindings.bindings.map((b) => ({
      id: b.command.id,
      title: b.command.title,
      group: b.command.group,
      shortcut: b.shortcut ? formatShortcutDisplay(b.shortcut) : undefined,
      keywords: b.command.keywords,
      onSelect: () => {
        setRecentCommandIds(recordRecentCommand(b.command.id));
        handlersRef.current[b.command.id]?.();
      },
    }));
    base.push(
      {
        id: 'view.openExtensions',
        title: 'Extensions: Open Extension Store',
        group: 'Extensions',
        shortcut: 'Ctrl Shift X',
        keywords: ['extensions', 'store', 'vscode', 'vsix', 'themes', 'plugins'],
        onSelect: () => {
          setRecentCommandIds(recordRecentCommand('view.openExtensions'));
          handlersRef.current['view.openExtensions']?.();
        },
      },
      {
        id: 'lsp.problems',
        title: 'View: Toggle Problems Panel',
        group: 'LSP & Diagnostics',
        shortcut: undefined,
        keywords: ['problems', 'errors', 'warnings', 'diagnostics', 'lsp'],
        onSelect: () => {
          setProblemsOpen(true);
          setActiveBottomTab('problems');
        },
      },
      {
        id: 'lsp.servers',
        title: 'LSP: Manage Native Language Servers',
        group: 'LSP & Diagnostics',
        shortcut: undefined,
        keywords: ['lsp', 'rust-analyzer', 'typescript', 'pyright', 'gopls', 'clangd'],
        onSelect: () => {
          openSettings('plugins');
        },
      },
      {
        id: 'lsp.format',
        title: 'LSP: Format Document',
        group: 'LSP & Diagnostics',
        shortcut: 'Shift Alt F',
        keywords: ['format', 'prettier', 'lsp'],
        onSelect: () => {
          if (!activeTab) return;
          void useLspStore
            .getState()
            .requestFormat(activeTab.language, activeTab.path, activeTab.indentSize, activeTab.useSpaces)
            .then(async (lspEdits) => {
              const edits =
                lspEdits.length > 0
                  ? lspEdits
                  : await useExtHostStore
                      .getState()
                      .requestFormat(activeTab.path, activeTab.indentSize, activeTab.useSpaces);
              if (edits.length > 0 && edits[0]?.new_text !== undefined) {
                updateContent(activeTab.id, edits[0].new_text, 'Format Document');
              } else if (activeTab.language === 'json') {
                applyTransform('Format JSON', (txt) => formatDocumentText(txt, 'json-pretty'));
              } else if (activeTab.language === 'html' || activeTab.language === 'xml') {
                applyTransform('Format XML/HTML', (txt) => formatDocumentText(txt, 'xml-pretty'));
              }
            });
        },
      },
    );
    for (const sidecarCmd of extHostStatus.registered_commands) {
      const cid = `sidecar:${sidecarCmd}`;
      base.push({
        id: cid,
        title: `VS Code Ext: ${sidecarCmd}`,
        group: 'VS Code Extension Host',
        shortcut: undefined,
        keywords: ['vscode', 'extension', 'sidecar', sidecarCmd],
        onSelect: () => {
          setRecentCommandIds(recordRecentCommand(cid));
          void useExtHostStore.getState().executeCommand(sidecarCmd);
        },
      });
    }
    for (const ext of installedExtensions) {
      if (!ext.enabled || !ext.worker_source || ext.install_dir.startsWith('builtin://')) continue;
      for (const cmdTitle of ext.commands) {
        const cid = `ext:${ext.id}:${cmdTitle}`;
        base.push({
          id: cid,
          title: `${ext.display_name}: ${cmdTitle}`,
          group: 'Extensions',
          shortcut: undefined,
          keywords: [ext.id, ext.display_name, cmdTitle],
          onSelect: () => {
            setRecentCommandIds(recordRecentCommand(cid));
            void handleRunPlugin(ext.id, cmdTitle, ext.manifest_json);
          },
        });
      }
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveBindings.bindings, installedExtensions, extHostStatus.registered_commands]);

  // [QW-#1] Fuzzy Quick Open items across open tabs, workspace tree files, and recent files.
  const quickOpenItems: CommandPaletteItem[] = useMemo(() => {
    const items: CommandPaletteItem[] = [];
    const seenPaths = new Set<string>();

    for (const tab of tabs) {
      if (tab.path) seenPaths.add(tab.path);
      items.push({
        id: `tab:${tab.id}`,
        title: tab.title,
        subtitle: tab.path ? middleTruncatePath(tab.path, 44) : 'Unsaved buffer',
        group: 'Open tabs',
        shortcut: getLanguageDisplayName(tab.language),
        filename: tab.title,
        keywords: [tab.path ?? tab.title, tab.language],
        onSelect: () => {
          setActiveTab(tab.id);
          closeSettings();
        },
      });
    }

    for (const entry of workspaceEntries) {
      if (entry.is_dir || seenPaths.has(entry.path)) continue;
      seenPaths.add(entry.path);
      items.push({
        id: `ws:${entry.path}`,
        title: entry.name,
        subtitle: middleTruncatePath(entry.path, 44),
        group: 'Workspace files',
        filename: entry.name,
        keywords: [entry.path],
        onSelect: () => {
          void openFileFromWorkspaceOrDisk(entry.path, entry.name);
        },
      });
    }

    for (const recent of recentFiles) {
      if (seenPaths.has(recent.path)) continue;
      seenPaths.add(recent.path);
      items.push({
        id: `recent:${recent.path}`,
        title: recent.title,
        subtitle: middleTruncatePath(recent.folder || recent.path, 44),
        group: 'Recent files',
        filename: recent.title,
        keywords: [recent.path, recent.folder],
        onSelect: () => {
          void openFileFromWorkspaceOrDisk(recent.path, recent.title);
        },
      });
    }

    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabs, workspaceEntries, recentFiles]);

  const loadHugeChunk = async (deltaBytes: number) => {
    if (!activeTab?.path) return;
    const nextOffset = Math.max(0, hugeOffset + deltaBytes);
    const res = await ipcCommands.readHugeFileChunk(activeTab.path, nextOffset, 256 * 1024);
    if (res.status === 'ok') {
      setHugeOffset(res.data.offset);
      useEditorStore.setState((s) => {
        const t = s.tabs.find((item) => item.id === activeTab.id);
        if (t) t.content = res.data.content;
      });
    }
  };

  const handleCloseMainWindow = async () => {
    // [OPTIMASI-#2] Flush latest session snapshot before closing window to prevent 250ms data loss.
    if (sessionReadyRef.current) {
      await saveSessionSnapshot(exportSessionSnapshot());
    }
    await closeAppWindow();
  };

  const submitFsModal = async () => {
    if (!fsModal || !fsModal.value.trim()) return;
    const name = fsModal.value.trim();
    try {
      if (fsModal.kind === 'rename') {
        const parent = fsModal.basePath.replace(/[\\/][^\\/]+$/, '');
        const sep = fsModal.basePath.includes('\\') ? '\\' : '/';
        const nextPath = parent ? `${parent}${sep}${name}` : name;
        await renameWorkspaceEntry(fsModal.basePath, nextPath);
        setSelectedTreeId(`fs:${nextPath}`);
      } else {
        const sep = fsModal.basePath.includes('\\') ? '\\' : '/';
        const targetPath = `${fsModal.basePath}${sep}${name}`;
        await createWorkspaceEntry(targetPath, fsModal.kind === 'new_folder');
        if (fsModal.kind === 'new_file') {
          openDocument({
            path: targetPath,
            title: name,
            content: '',
            encoding: settings.defaultEncoding,
            eol: settings.defaultEol,
            sizeBytes: 0,
            isHugeFile: false,
          });
        }
      }
      setFsModal(null);
      await refreshWorkspace();
    } catch (err) {
      push({
        title: 'Filesystem operation failed',
        description: err instanceof Error ? err.message : String(err),
        tone: 'danger',
      });
    }
  };

  return (
    <div className={styles.shell} data-testid="flint-shell">
      <a
        href="#main-editor"
        className={styles.skipLink}
        onClick={(e) => {
          e.preventDefault();
          const editorInput = document.querySelector<HTMLElement>(
            '#main-editor .cm-content, #main-editor [role="button"], #main-editor',
          );
          editorInput?.focus();
        }}
      >
        {t('skipLink')}
      </a>
      {/* [OPTIMASI-#8] Use data-tauri-drag-region="deep" across TitleBar */}
      <TitleBar
        resolvedTheme={resolvedTheme === 'light' ? 'light' : 'dark'}
        workspaceLabel={
          workspaceRoot
            ? workspaceRoot.split(/[\\/]/).pop() || workspaceRoot
            : activeTab
              ? `${activeTab.title}${activeTab.isDirty ? ' *' : ''}`
              : 'workspace'
        }
        activeTabAvailable={Boolean(activeTab)}
        terminalOpen={terminalOpen}
        splitActive={splitMode !== 'none'}
        settingsOpen={settingsOpen}
        sidebarVisible={sidebarVisible}
        markdownPreviewOpen={markdownPreviewOpen}
        hexOpen={hexState.open}
        shortcutFor={shortcutFor}
        onNewFile={() => runWorkspaceAction(() => newTab())}
        onOpenFile={() => runWorkspaceAction(() => void handleOpenFile())}
        onOpenFolder={() => runWorkspaceAction(() => void handleOpenFolder())}
        onSave={() => runWorkspaceAction(() => activeTab && void handleSaveTab(activeTab.id))}
        onSaveAs={() => runWorkspaceAction(() => activeTab && void handleSaveTab(activeTab.id, true))}
        onCloseTab={() => activeTab && handleRequestClose(activeTab.id)}
        onExportHtml={() => runWorkspaceAction(() => activeTab && void exportDocumentAsHtml(activeTab.title, activeTab.content))}
        onUndo={() => handlersRef.current['edit.undo']?.()}
        onRedo={() => handlersRef.current['edit.redo']?.()}
        onFindInBuffer={() => handlersRef.current['search.find']?.()}
        onFindInFiles={() => handlersRef.current['search.findInFiles']?.()}
        onToggleSidebar={() => setSidebarVisible(!sidebarVisible)}
        onToggleSplit={() =>
          runWorkspaceAction(() => setSplitMode(splitMode === 'none' ? 'horizontal' : 'none'))
        }
        onToggleMarkdownPreview={() => {
          editorRef.current?.flushContent();
          runWorkspaceAction(() => setMarkdownPreviewOpen((v) => !v));
        }}
        onToggleHex={() => runWorkspaceAction(() => void handleToggleHexViewer())}
        onCompareSaved={() => runWorkspaceAction(() => handleCompareSaved())}
        onOpenExtensions={() => handlersRef.current['view.openExtensions']?.()}
        onToggleTerminal={() =>
          runWorkspaceAction(() => {
            const next = !terminalOpen;
            setTerminalOpen(next);
            if (next) setActiveBottomTab('terminal');
          })
        }
        onToggleProblems={() => {
          setProblemsOpen(true);
          setActiveBottomTab('problems');
        }}
        onOpenQuickOpen={() => setQuickOpenOpen(true)}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onOpenSettings={(section = 'appearance') => {
          if (settingsOpen && section === 'appearance') closeSettings();
          else openSettings(section);
        }}
        onToggleTheme={() => {
          const next = resolvedTheme === 'dark' ? 'light' : 'dark';
          setExtensionTheme(null);
          useExtensionStore.getState().setActiveVscodeThemeId(null);
          setTheme(next);
          updateSettings({ theme: next });
        }}
        onMinimize={() => void minimizeAppWindow()}
        onToggleMaximize={() => void toggleMaximizeAppWindow()}
        onCloseWindow={() => void handleCloseMainWindow()}
      />

      <main id="main-editor" tabIndex={-1} className={styles.workspace}>
        <ActivityBar
          railMode={railMode}
          sidebarVisible={sidebarVisible}
          settingsOpen={settingsOpen}
          diffActive={Boolean(diffTarget)}
          hexActive={hexState.open}
          resolvedTheme={resolvedTheme === 'light' ? 'light' : 'dark'}
          onToggleExplorer={() => {
            closeSettings();
            if (railMode === 'explorer') {
              setSidebarVisible(!sidebarVisible);
            } else {
              setRailMode('explorer');
              setSidebarVisible(true);
            }
          }}
          onSelectSearch={() => {
            closeSettings();
            setRailMode('search');
            setSidebarVisible(true);
          }}
          onOpenDiff={() => {
            closeSettings();
            setRailMode('diff');
            handleCompareSaved();
          }}
          onOpenExtensions={() => {
            closeSettings();
            setRailMode('extensions');
          }}
          onToggleHex={() => {
            closeSettings();
            setRailMode('hex');
            void handleToggleHexViewer();
          }}
          onToggleTheme={() => {
            const next = resolvedTheme === 'dark' ? 'light' : 'dark';
            setExtensionTheme(null);
            useExtensionStore.getState().setActiveVscodeThemeId(null);
            setTheme(next);
            updateSettings({ theme: next });
          }}
          onToggleSettings={() => (settingsOpen ? closeSettings() : openSettings('appearance'))}
        />

        <div className={styles.workspaceBody}>
        {settingsOpen ? (
          <Suspense fallback={<div className={styles.suspenseFallback}><Spinner /></div>}>
            <SettingsView
              onOpenConfigFile={(kind) => void handleOpenConfigFile(kind)}
              onOpenExtensionStore={() => {
                closeSettings();
                setRailMode('extensions');
              }}
              onClose={closeSettings}
            />
          </Suspense>
        ) : railMode === 'extensions' ? (
          <Suspense fallback={<div className={styles.suspenseFallback}><Spinner /></div>}>
            <ExtensionStoreView onBackToEditor={() => setRailMode('explorer')} />
          </Suspense>
        ) : (
        <SplitPane orientation="horizontal">
          {sidebarVisible ? (
            <>
              <SplitPanel defaultSize={railMode === 'search' ? 304 : 256} minSize={200} maxSize={440}>
                <SidebarContainer
                  mode={railMode === 'search' ? 'search' : 'explorer'}
                  treeFilter={treeFilter}
                  onTreeFilterChange={setTreeFilter}
                  explorerNodes={explorerNodes}
                  expandedTreeIds={expandedTreeIds}
                  onExpandedTreeIdsChange={setExpandedTreeIds}
                  selectedTreeId={selectedTreeId ?? activeTabId ?? ''}
                  onSelectTreeNode={(id) => void handleSelectTreeNode(id)}
                  treeContainerRef={treeContainerRef}
                  treeHeight={treeHeight}
                  explorerContextItems={explorerContextItems}
                  hasActiveTab={Boolean(activeTab)}
                  onBackToExplorer={() => setRailMode('explorer')}
                  onRunSearch={(quiet) => void handleRunWorkspaceSearch(quiet)}
                  onOpenConfirmReplace={() => setConfirmReplaceOpen(true)}
                  onJumpToHit={(fp, ln, col) => void handleJumpToHit(fp, ln, col)}
                  onNewFileModal={() => setFsModal({ kind: 'new_file', basePath: resolveFsBaseDir(), value: '' })}
                  onNewFolderModal={() => setFsModal({ kind: 'new_folder', basePath: resolveFsBaseDir(), value: '' })}
                  onOpenFolder={() => void handleOpenFolder()}
                  onSaveActiveTab={() => activeTab && void handleSaveTab(activeTab.id)}
                />
              </SplitPanel>
              <SplitHandle orientation="horizontal" />
            </>
          ) : null}

          <SplitPanel>
            <div className={styles.mainColumn}>
              {activeTab ? (
                <>
                  <TabBar
                    tabs={tabs}
                    activeTabId={activeTabId}
                    onSelect={setActiveTab}
                    onRequestClose={handleRequestClose}
                    onReorder={reorderTabs}
                    onAddTab={() => newTab()}
                    onTogglePin={togglePin}
                    onCloseOthers={closeOtherTabs}
                    onCloseToRight={closeTabsToRight}
                    onCloseSaved={closeSavedTabs}
                  />

                  <BreadcrumbBar
                    title={activeTab.title}
                    filePath={activeTab.path}
                    workspaceRoot={workspaceRoot}
                    languageId={activeTab.language}
                    markdownPreviewOpen={markdownPreviewOpen}
                    symbols={symbolBreadcrumbs}
                    onJumpToLine={(line) => editorRef.current?.gotoLine(line)}
                    onToggleMarkdownPreview={() => {
                      editorRef.current?.flushContent();
                      setMarkdownPreviewOpen((v) => !v);
                    }}
                    onFormatJson={() => applyTransform('Format JSON', (txt) => formatDocumentText(txt, 'json-pretty'))}
                  />

                  {activeTab.isHugeFile && !activeTab.isBinary ? (
                    <div className={styles.hugeBanner}>
                      <span>
                        Huge File Read-Only Mode ({formatBytes(activeTab.sizeBytes)}) · Offset {formatBytes(hugeOffset)}
                      </span>
                      <div className={styles.hugeActions}>
                        <Button size="sm" isDisabled={hugeOffset === 0} onPress={() => void loadHugeChunk(-256 * 1024)}>
                          Previous Chunk
                        </Button>
                        <Button size="sm" onPress={() => void loadHugeChunk(256 * 1024)}>
                          Next Chunk
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  <SplitPane orientation="vertical">
                    <SplitPanel>
                      {hexState.open ? (
                        <Suspense fallback={<div className={styles.suspenseFallback}><Spinner /></div>}>
                          <HexViewer
                            title={activeTab.title}
                            bytes={hexState.bytes}
                            totalBytes={hexState.totalBytes}
                            onPageChange={
                              activeTab.path
                                ? (nextOffset) => void handleToggleHexViewer(true, nextOffset)
                                : undefined
                            }
                            onClose={() => setHexState({ open: false, bytes: [], totalBytes: 0 })}
                          />
                        </Suspense>
                      ) : activeTab.isBinary ? (
                        <BinaryInterstitial
                          title={activeTab.title}
                          filePath={activeTab.path}
                          sizeBytes={activeTab.sizeBytes}
                          onOpenHex={() => void handleToggleHexViewer(true, 0)}
                          onOpenAsText={() => void handleOpenBinaryAsText(activeTab.id, activeTab.path)}
                        />
                      ) : diffTarget ? (
                        <Suspense fallback={<div className={styles.suspenseFallback}><Spinner /></div>}>
                          <DiffViewer
                            leftLabel={diffTarget.leftLabel}
                            rightLabel={diffTarget.rightLabel}
                            leftText={diffTarget.leftText}
                            rightText={diffTarget.rightText}
                            fontSize={settings.fontSize}
                            availableTabs={tabs}
                            activeFilePath={activeTab.path}
                            onClose={() => setDiffTarget(null)}
                          />
                        </Suspense>
                      ) : (
                      <SplitPane orientation={splitMode === 'vertical' ? 'vertical' : 'horizontal'}>
                        <SplitPanel>
                          <div
                            className={styles.splitGroupWrap}
                            onMouseDown={() => setFocusedPane('primary')}
                          >
                            {splitMode !== 'none' ? (
                              <div
                                className={`${styles.splitGroupHeader} ${
                                  focusedPane === 'primary' ? styles.splitGroupHeaderFocused : ''
                                }`}
                              >
                                <span>{activeTab.title}</span>
                                <span className={styles.splitGroupLabel}>Group 1</span>
                              </div>
                            ) : null}
                            <SplitPane orientation="horizontal">
                              <SplitPanel>
                                <ContextMenu items={contextItems}>
                                  <div className={styles.editorViewport}>
                                    <CodeMirrorEditor
                                      ref={editorRef}
                                      docId={activeTab.id}
                                      value={activeTab.content}
                                      language={activeTab.language}
                                      wordWrap={activeTab.wordWrap}
                                      showWhitespace={activeTab.showWhitespace}
                                      showMinimap={activeTab.showMinimap}
                                      indentSize={activeTab.indentSize}
                                      useSpaces={activeTab.useSpaces}
                                      spellCheck={activeTab.spellCheck}
                                      emmetEnabled={settings.emmetEnabled}
                                      zoomPct={activeTab.zoomPct}
                                      baseFontSize={settings.fontSize}
                                      isReadOnly={activeTab.isHugeFile}
                                      snippets={activeLanguageSnippets}
                                      diagnostics={activeDiagnostics}
                                      bookmarks={activeTab.bookmarks}
                                      onChange={(next) => updateContent(activeTab.id, next)}
                                      onDirtyMetaChange={(dirty, bytes) => markBufferDirtyMeta(activeTab.id, dirty, bytes)}
                                      onCursorChange={(ln, col, selCount, selChars) =>
                                        updateCursor(activeTab.id, ln, col, selCount, selChars)
                                      }
                                      onBreadcrumbsChange={setSymbolBreadcrumbs}
                                      onToggleBookmark={(ln) => toggleBookmark(activeTab.id, ln)}
                                      onZoomDelta={(delta) => adjustZoom(activeTab.id, delta)}
                                      onRequestCompletions={async (line0, col0) => {
                                        const [lspItems, extItems] = await Promise.all([
                                          useLspStore
                                            .getState()
                                            .requestCompletions(activeTab.language, activeTab.path, line0, col0),
                                          useExtHostStore
                                            .getState()
                                            .requestCompletions(activeTab.path, line0, col0),
                                        ]);
                                        return [...lspItems, ...extItems];
                                      }}
                                      onRequestHover={(line0, col0) =>
                                        useLspStore
                                          .getState()
                                          .requestHover(activeTab.language, activeTab.path, line0, col0)
                                      }
                                      onGotoDefinition={(line0, col0) => {
                                        void useLspStore
                                          .getState()
                                          .requestDefinition(activeTab.language, activeTab.path, line0, col0)
                                          .then((locs) => {
                                            const first = locs[0];
                                            if (!first) return;
                                            if (first.uri === activeTab.path) {
                                              editorRef.current?.gotoLine(first.line, first.column);
                                            } else {
                                              const title = first.uri.split(/[\\/]/).pop() || first.uri;
                                              void openFileFromWorkspaceOrDisk(first.uri, title).then(() => {
                                                window.setTimeout(() => {
                                                  editorRef.current?.gotoLine(first.line, first.column);
                                                }, 50);
                                              });
                                            }
                                          });
                                      }}
                                    />
                                    {searchState.findOpen ? (
                                      <Suspense fallback={null}>
                                        <FindWidget
                                          isOpen={searchState.findOpen}
                                          matchCount={bufferSearch.matches.length}
                                          activeIndex={searchState.activeMatchIndex}
                                          patternError={bufferSearch.error}
                                          onNext={() => jumpToMatchIndex(searchState.activeMatchIndex + 1)}
                                          onPrev={() => jumpToMatchIndex(searchState.activeMatchIndex - 1)}
                                          onReplace={handleReplaceOne}
                                          onReplaceAll={handleReplaceAllBuffer}
                                          onClose={() => searchState.setFindOpen(false)}
                                        />
                                      </Suspense>
                                    ) : null}
                                  </div>
                                </ContextMenu>
                              </SplitPanel>

                              {historyPanelOpen ? (
                                <>
                                  <SplitHandle orientation="horizontal" />
                                  <SplitPanel defaultSize={260} minSize={180} maxSize={400}>
                                    <Suspense fallback={<div className={styles.suspenseFallback}><Spinner /></div>}>
                                      <UndoHistoryPanel
                                        entries={activeTab.history}
                                        activeIndex={activeTab.historyIndex}
                                        onRestore={(idx) => restoreHistoryEntry(activeTab.id, idx)}
                                      />
                                    </Suspense>
                                  </SplitPanel>
                                </>
                              ) : null}
                            </SplitPane>
                          </div>
                        </SplitPanel>

                        {splitMode !== 'none' && secondaryTab ? (
                          <>
                            <SplitHandle orientation={splitMode === 'vertical' ? 'vertical' : 'horizontal'} />
                            <SplitPanel>
                              <div
                                className={styles.splitGroupWrap}
                                onMouseDown={() => setFocusedPane('secondary')}
                              >
                                <div
                                  className={`${styles.splitGroupHeader} ${
                                    focusedPane === 'secondary' ? styles.splitGroupHeaderFocused : ''
                                  }`}
                                >
                                  <span>{secondaryTab.title}</span>
                                  <div className={styles.splitGroupActions}>
                                    <Popover
                                      placement="bottom-end"
                                      trigger={
                                        <span role="button" tabIndex={0} className={styles.splitSwitchTrigger}>
                                          <span>Switch tab</span>
                                          <Icon name="chevron-down" size={12} />
                                        </span>
                                      }
                                      content={
                                        <Menu
                                          ariaLabel="Split tab"
                                          items={tabs.map((t) => ({
                                            id: t.id,
                                            label: t.title,
                                            onSelect: () => setSecondaryTab(t.id),
                                          }))}
                                        />
                                      }
                                    />
                                    <IconButton
                                      icon="close"
                                      size="sm"
                                      label="Close split view"
                                      onPress={() => setSplitMode('none')}
                                    />
                                  </div>
                                </div>
                                <div className={styles.secondaryEditorViewport}>
                                  <CodeMirrorEditor
                                    docId={`split-${secondaryTab.id}`}
                                    value={secondaryTab.content}
                                    language={secondaryTab.language}
                                    wordWrap={secondaryTab.wordWrap}
                                    showWhitespace={secondaryTab.showWhitespace}
                                    showMinimap={false}
                                    indentSize={secondaryTab.indentSize}
                                    useSpaces={secondaryTab.useSpaces}
                                    spellCheck={secondaryTab.spellCheck}
                                    emmetEnabled={settings.emmetEnabled}
                                    zoomPct={secondaryTab.zoomPct}
                                    baseFontSize={settings.fontSize}
                                    isReadOnly={secondaryTab.isHugeFile}
                                    bookmarks={secondaryTab.bookmarks}
                                    onChange={(next) => updateContent(secondaryTab.id, next)}
                                  />
                                </div>
                              </div>
                            </SplitPanel>
                          </>
                        ) : null}
                        {markdownPreviewOpen ? (
                          <>
                            <SplitHandle orientation="horizontal" />
                            <SplitPanel defaultSize={420} minSize={240}>
                              <Suspense fallback={<div className={styles.suspenseFallback}><Spinner /></div>}>
                                <MarkdownPreview
                                  title={activeTab.title}
                                  content={activeTab.content}
                                  onClose={() => setMarkdownPreviewOpen(false)}
                                />
                              </Suspense>
                            </SplitPanel>
                          </>
                        ) : null}
                      </SplitPane>
                      )}
                    </SplitPanel>

                    {(terminalOpen || searchState.resultsPanelOpen || outputOpen || problemsOpen) ? (
                      <>
                        <SplitHandle orientation="vertical" />
                        <SplitPanel defaultSize={220} minSize={120}>
                          <BottomDock
                            activeBottomTab={activeBottomTab}
                            onSelectTab={(tab) => {
                              if (tab === 'terminal') setTerminalOpen(true);
                              else if (tab === 'problems') setProblemsOpen(true);
                              else if (tab === 'output') setOutputOpen(true);
                              else if (tab === 'search') searchState.setResultsPanelOpen(true, 'results');
                              setActiveBottomTab(tab);
                            }}
                            onCloseAll={() => {
                              setTerminalOpen(false);
                              searchState.setResultsPanelOpen(false);
                              setOutputOpen(false);
                              setProblemsOpen(false);
                            }}
                            onCloseTerminal={() => setTerminalOpen(false)}
                            onCloseSearch={() => searchState.setResultsPanelOpen(false)}
                            showSearchTab={searchState.resultsPanelOpen || activeBottomTab === 'search'}
                            searchHitCount={searchState.groups.reduce((acc, g) => acc + g.hits.length, 0)}
                            terminalShell={settings.terminalShell}
                            terminalFontSize={settings.terminalFontSize}
                            workspaceRoot={workspaceRoot}
                            activeDiagnostics={activeDiagnostics}
                            logs={[...outputLogs, ...lspLogs, ...extHostLogs]}
                            isReplacing={isReplacing}
                            onRunSearch={() => void handleRunWorkspaceSearch(false)}
                            onOpenConfirmReplace={() => setConfirmReplaceOpen(true)}
                            onCancelSearch={() => void cancelSearchRef.current?.()}
                            onJumpToHit={(fp, ln, col) => void handleJumpToHit(fp, ln, col)}
                            onGotoLine={(ln, col) => editorRef.current?.gotoLine(ln, col)}
                          />
                        </SplitPanel>
                      </>
                    ) : null}
                  </SplitPane>
                </>
              ) : (
                <WelcomeView
                  recentFiles={recentFiles}
                  logoVariant={resolvedTheme === 'dark' ? 'dark' : 'light'}
                  onNewFile={() => newTab()}
                  onOpenFile={() => void handleOpenFile()}
                  onOpenFolder={() => void handleOpenFolder()}
                  onOpenRecent={(entry) => void handleOpenRecent(entry)}
                  onOpenExtensions={() => setRailMode('extensions')}
                />
              )}
            </div>
          </SplitPanel>
        </SplitPane>
        )}
        </div>
      </main>

      <ShellStatusBar
        activeTab={activeTab}
        splitActive={splitMode !== 'none'}
        gitBranch={gitBranch}
        problemCounts={problemCounts}
        extHostStatusItems={Object.values(extHostStatusItems)}
        settingsOpen={settingsOpen}
        extensionsOpen={railMode === 'extensions'}
        hexOpen={hexState.open}
        diffLabel={diffTarget ? `${diffTarget.leftLabel} vs ${diffTarget.rightLabel}` : null}
        terminalOpen={terminalOpen}
        resolvedTheme={resolvedTheme === 'light' ? 'light' : 'dark'}
        onToggleProblems={() => {
          if (problemsOpen && activeBottomTab === 'problems') {
            setProblemsOpen(false);
          } else {
            setProblemsOpen(true);
            setActiveBottomTab('problems');
          }
        }}
        onExecuteExtCommand={(cmd) => void useExtHostStore.getState().executeCommand(cmd)}
        onFormatJson={() =>
          runWorkspaceAction(() => applyTransform('Format JSON', (tx) => formatDocumentText(tx, 'json-pretty')))
        }
        onFormatXml={() =>
          runWorkspaceAction(() => applyTransform('Format XML/HTML', (tx) => formatDocumentText(tx, 'xml-pretty')))
        }
        onEmmetExpand={() => handlersRef.current['emmet.expand']?.()}
        onEmmetWrap={() => runWorkspaceAction(() => setEmmetWrapModalOpen(true))}
        onUppercase={() =>
          runWorkspaceAction(() => applyTransform('UPPERCASE', (tx) => convertCase(tx, 'upper')))
        }
        onCamelCase={() =>
          runWorkspaceAction(() => applyTransform('camelCase', (tx) => convertCase(tx, 'camel')))
        }
        onBase64Encode={() =>
          runWorkspaceAction(() => applyTransform('Base64 Encode', (tx) => encodeDecodeText(tx, 'base64-encode')))
        }
        onTrimWhitespace={() =>
          runWorkspaceAction(() => applyTransform('Trim Whitespace', trimTrailingWhitespace))
        }
        onChangeEncoding={(id, enc) => runWorkspaceAction(() => setTabEncoding(id, enc))}
        onChangeEol={(id, eol) => runWorkspaceAction(() => setTabEol(id, eol))}
        onToggleWordWrap={(id) => runWorkspaceAction(() => toggleTabOption(id, 'wordWrap'))}
        onChangeLanguage={(id, langId) =>
          runWorkspaceAction(() => void handleChangeTabLanguage(id, langId))
        }
        onToggleTerminal={() =>
          runWorkspaceAction(() => {
            const next = !terminalOpen;
            setTerminalOpen(next);
            if (next) setActiveBottomTab('terminal');
          })
        }
        onToggleTheme={() => {
          const next = resolvedTheme === 'dark' ? 'light' : 'dark';
          setExtensionTheme(null);
          useExtensionStore.getState().setActiveVscodeThemeId(null);
          setTheme(next);
          updateSettings({ theme: next });
        }}
      />

      <ModalHost
        gotoOpen={gotoOpen}
        gotoLineNum={gotoLineNum}
        onGotoLineNumChange={setGotoLineNum}
        onCloseGoto={() => setGotoOpen(false)}
        onSubmitGoto={() => {
          editorRef.current?.gotoLine(gotoLineNum);
          setGotoOpen(false);
        }}
        fsModal={fsModal}
        onFsModalChange={setFsModal}
        onSubmitFsModal={() => void submitFsModal()}
        confirmReplaceOpen={confirmReplaceOpen}
        replaceQuery={searchState.query}
        replaceText={searchState.replacement}
        replaceScopeLabel={
          searchState.scope === 'current_file'
            ? activeTab?.title ?? 'current file'
            : searchState.scope === 'open_tabs'
              ? `${tabs.length} open tab(s)`
              : searchState.folderPath || 'workspace folder'
        }
        isReplacing={isReplacing}
        onCloseConfirmReplace={() => setConfirmReplaceOpen(false)}
        onSubmitReplace={() => void handleReplaceInFiles()}
        pendingCloseTitle={pendingCloseTab?.title ?? null}
        onCancelPendingClose={() => setPendingCloseTabId(null)}
        onDiscardPendingClose={() => {
          if (pendingCloseTab) closeTab(pendingCloseTab.id);
          setPendingCloseTabId(null);
        }}
        onSavePendingClose={() => {
          if (!pendingCloseTab) return;
          void handleSaveTab(pendingCloseTab.id).then((ok) => {
            if (ok) {
              closeTab(pendingCloseTab.id);
              setPendingCloseTabId(null);
            }
          });
        }}
        emmetWrapOpen={emmetWrapModalOpen}
        emmetWrapAbbr={emmetWrapAbbr}
        onEmmetWrapAbbrChange={setEmmetWrapAbbr}
        onCloseEmmetWrap={() => setEmmetWrapModalOpen(false)}
        onSubmitEmmetWrap={() => {
          editorRef.current?.wrapWithEmmet(emmetWrapAbbr);
          setEmmetWrapModalOpen(false);
        }}
        trustedPromptRoot={pendingTrustRoot}
        onTrustWorkspace={(root) => {
          trustWorkspaceRoot(root);
          push({ title: 'Workspace trusted', description: root, tone: 'success' });
        }}
        onDeclineTrust={() => {
          clearTrustPrompt();
          push({ title: 'Restricted Mode active', description: 'Extension Host paused for untrusted workspace', tone: 'info' });
        }}
        extHostWebview={extHostWebview}
        onCloseExtHostWebview={() => useExtHostStore.getState().setActiveWebview(null)}
        quickOpenOpen={quickOpenOpen}
        quickOpenItems={quickOpenItems}
        onCloseQuickOpen={() => setQuickOpenOpen(false)}
        paletteOpen={paletteOpen}
        paletteCommands={paletteCommands}
        recentCommandIds={recentCommandIds}
        onClosePalette={() => setPaletteOpen(false)}
      />
    </div>
  );
}

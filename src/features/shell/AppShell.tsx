import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { useTranslation } from 'react-i18next';
import {
  ACCENT_PRESETS,
  AccentSwatchPicker,
  Badge,
  BrandLogo,
  Button,
  CommandPalette,
  ContextMenu,
  Divider,
  IconButton,
  Menu,
  MenuBar,
  Modal,
  NumberField,
  Popover,
  Presence,
  SearchField,
  Spinner,
  SplitHandle,
  SplitPane,
  SplitPanel,
  StatusBar,
  TextField,
  Tooltip,
  Tree,
  useToast,
  type CommandPaletteItem,
  type MenuBarMenu,
  type MenuEntry,
  type TreeNode,
} from '../../ui';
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
  type FileEncoding,
  type HashAlgorithm,
  type LineEnding,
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
  saveFileDocument,
  toggleMaximizeAppWindow,
} from '../../core/ipc/fileService';
import {
  convertCase,
  encodeDecodeText,
  formatCurrentTimestamp,
  formatDocumentText,
  joinLines,
  removeDuplicateLines,
  removeEmptyLines,
  sortLines,
  splitLinesByDelimiter,
  trimTrailingWhitespace,
} from '../../core/text/textTools';
import { useEditorStore, type RecentFileEntry } from '../../stores/editorStore';
import { useSearchStore } from '../../stores/searchStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { runReplaceInFiles, startStreamingSearch } from '../../core/ipc/searchService';
import { computeBufferMatches, formatReplacementText, replaceAllInBuffer } from '../search/bufferSearch';
import { FindWidget } from '../search/FindWidget';
import { SearchResultsPanel } from '../search/SearchResultsPanel';
import { executePluginCommand } from '../../core/plugins';
import { getFileAccentToken, middleTruncatePath } from '../../core/text/pathUtils';
import { BreadcrumbBar } from '../editor/BreadcrumbBar';
import type { SymbolCrumb } from '../editor/breadcrumbs';
import { CodeMirrorEditor, type CodeMirrorHandle } from '../editor/CodeMirrorEditor';
import { getLanguageDisplayName, getPrimaryLanguages } from '../editor/languages';
import { UndoHistoryPanel } from '../editor/UndoHistoryPanel';
import { TabBar } from '../tabs/TabBar';
import { WelcomeView } from './WelcomeView';
import styles from './AppShell.module.css';

// [OPTIMASI-#5] Lazy-load heavy secondary panels to shrink initial startup bundle parse time.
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
const TerminalPanel = lazy(() =>
  import('../terminal/TerminalPanel').then((m) => ({ default: m.TerminalPanel })),
);

const ENCODING_OPTIONS: Array<{ id: FileEncoding; label: string }> = [
  { id: 'utf8', label: 'UTF-8' },
  { id: 'utf8_bom', label: 'UTF-8 BOM' },
  { id: 'utf16_le', label: 'UTF-16 LE' },
  { id: 'utf16_be', label: 'UTF-16 BE' },
  { id: 'windows1252', label: 'Windows-1252' },
  { id: 'iso88591', label: 'ISO-8859-1' },
  { id: 'shift_jis', label: 'Shift-JIS' },
  { id: 'gbk', label: 'GBK' },
  { id: 'windows1251', label: 'Windows-1251' },
];

const EOL_OPTIONS: LineEnding[] = ['LF', 'CRLF', 'CR'];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Main NotepadPeak desktop shell integrating custom titlebar, tabs, CodeMirror 6, and file I/O. */
export function AppShell() {
  const { t } = useTranslation();
  const { resolvedTheme, accent, setTheme, setAccent, setAnimationSpeed, setReduceAnimations } = useTheme();
  const { push } = useToast();
  const editorRef = useRef<CodeMirrorHandle>(null);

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
    toolbarVisible,
    historyPanelOpen,
    recentFiles,
    newTab,
    openDocument,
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
    setToolbarVisible,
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
  const [fsModal, setFsModal] = useState<{
    kind: 'new_file' | 'new_folder' | 'rename';
    basePath: string;
    value: string;
  } | null>(null);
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
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [markdownPreviewOpen, setMarkdownPreviewOpen] = useState(false);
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
    const unsubSession = useEditorStore.subscribe(() => {
      if (!sessionReadyRef.current) return;
      if (saveSessionTimerRef.current !== null) {
        window.clearTimeout(saveSessionTimerRef.current);
      }
      saveSessionTimerRef.current = window.setTimeout(() => {
        void saveSessionSnapshot(exportSessionSnapshot());
      }, 250);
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
    setTheme(settings.theme);
    setAccent(settings.accentColor);
    setAnimationSpeed(settings.animationSpeed);
    setReduceAnimations(settings.reduceAnimations);
  }, [
    hydrated,
    settings.theme,
    settings.accentColor,
    settings.animationSpeed,
    settings.reduceAnimations,
    setTheme,
    setAccent,
    setAnimationSpeed,
    setReduceAnimations,
  ]);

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

  const handleRunWorkspaceSearch = async () => {
    const cur = useSearchStore.getState();
    if (!cur.query.trim()) return;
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
    if (!root) {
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
    if (!workspaceRoot) return;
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

  const availableLanguages = useMemo(() => getPrimaryLanguages(), []);

  const explorerNodes: TreeNode[] = useMemo(() => {
    const bufferNodes: TreeNode[] = tabs.map((t) => ({
      id: t.id,
      name: t.isDirty ? `${t.title} ●` : t.title,
      kind: 'file',
      accentDot: getFileAccentToken(t.title),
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
            accentDot: getFileAccentToken(e.name),
          }));
      }
      const nodeMap = new Map<string, TreeNode & { children?: TreeNode[] }>();
      for (const e of matchingEntries) {
        nodeMap.set(e.path, {
          id: `fs:${e.path}`,
          name: e.name,
          kind: e.is_dir ? 'folder' : 'file',
          accentDot: !e.is_dir ? getFileAccentToken(e.name) : undefined,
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
        name: t('explorer.openBuffers'),
        kind: 'folder',
        children: filteredBuffers,
      },
    ];
    if (workspaceRoot) {
      const wsName = workspaceRoot.split(/[\\/]/).pop() || workspaceRoot;
      result.push({
        id: 'workspace-root',
        name: wsName.toUpperCase(),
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
    const tab = tabs.find((t) => t.id === tabId);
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
    if (!activeTab) return;
    setDiffTarget({
      leftLabel: `${activeTab.title} (saved)`,
      rightLabel: activeTab.title,
      leftText: activeTab.savedContent,
      rightText: activeTab.content,
    });
  };

  const handleCompareTabs = () => {
    if (!activeTab) return;
    const other = secondaryTab && secondaryTab.id !== activeTab.id
      ? secondaryTab
      : tabs.find((t) => t.id !== activeTab.id) ?? activeTab;
    setDiffTarget({
      leftLabel: activeTab.title,
      rightLabel: other.id === activeTab.id ? `${other.title} (saved)` : other.title,
      leftText: other.id === activeTab.id ? activeTab.savedContent : activeTab.content,
      rightText: other.content,
    });
  };

  const handleToggleHexViewer = async () => {
    if (hexState.open) {
      setHexState({ open: false, bytes: [], totalBytes: 0 });
      return;
    }
    if (!activeTab) return;
    if (activeTab.path) {
      const res = await ipcCommands.readFileBytes(activeTab.path, 0, 64 * 1024);
      if (res.status === 'ok') {
        setHexState({ open: true, bytes: res.data.bytes, totalBytes: res.data.total_bytes });
        return;
      }
    }
    const raw = Array.from(new TextEncoder().encode(activeTab.content));
    setHexState({ open: true, bytes: raw, totalBytes: raw.length });
  };

  const handleRunPlugin = async (pluginId: string, commandId: string) => {
    const sampleText = editorRef.current?.getSelectionOrAll().text ?? activeTab?.content ?? '';
    const res = await executePluginCommand(
      pluginId,
      commandId,
      sampleText,
      settings.pluginsEnabled,
    );
    if (!res.ok) {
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
    'search.findInFiles': () => searchState.setResultsPanelOpen(true, 'find_in_files'),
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
    'diff.compareSaved': () => handleCompareSaved(),
    'diff.compareTabs': () => handleCompareTabs(),
    'view.toggleTerminal': () => setTerminalOpen(!terminalOpen),
    'view.toggleMarkdownPreview': () => setMarkdownPreviewOpen(!markdownPreviewOpen),
    'view.toggleHexViewer': () => void handleToggleHexViewer(),
    'plugin.wordStats': () => void handleRunPlugin('notepadpeak.word-stats', 'countWords'),
    'plugin.reverseLines': () => void handleRunPlugin('notepadpeak.reverse-lines', 'reverseLines'),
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
    const root = workspaceRoot || 'notepadpeak';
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

  const rawMenuBarItems: MenuBarMenu[] = [
    {
      id: 'file',
      label: t('menu.file'),
      items: [
        { id: 'new', label: 'New File', shortcut: 'Ctrl N', icon: 'file-plus', onSelect: () => newTab() },
        { id: 'open', label: 'Open File…', shortcut: 'Ctrl O', icon: 'folder-open', onSelect: () => void handleOpenFile() },
        { id: 'open-folder', label: 'Open Folder…', onSelect: () => void handleOpenFolder() },
        { id: 'save', label: 'Save', shortcut: 'Ctrl S', icon: 'save', isDisabled: !activeTab, onSelect: () => activeTab && void handleSaveTab(activeTab.id) },
        { id: 'save-as', label: 'Save As…', shortcut: 'Ctrl Shift S', isDisabled: !activeTab, onSelect: () => activeTab && void handleSaveTab(activeTab.id, true) },
        { id: 'sep-f1', type: 'separator' },
        { id: 'settings', label: 'Settings…', shortcut: 'Ctrl ,', onSelect: () => openSettings('appearance') },
        {
          id: 'export-html',
          label: 'Export HTML…',
          isDisabled: !activeTab,
          onSelect: () => activeTab && void exportDocumentAsHtml(activeTab.title, activeTab.content),
        },
        { id: 'close', label: 'Close Tab', shortcut: 'Ctrl W', isDisabled: !activeTab, onSelect: () => activeTab && handleRequestClose(activeTab.id) },
      ],
    },
    {
      id: 'edit',
      label: t('menu.edit'),
      items: [
        { id: 'undo', label: 'Undo', shortcut: 'Ctrl Z', icon: 'undo', onSelect: () => editorRef.current?.undo() },
        { id: 'redo', label: 'Redo', shortcut: 'Ctrl Y', icon: 'redo', onSelect: () => editorRef.current?.redo() },
        { id: 'sep-e1', type: 'separator' },
        { id: 'dup', label: 'Duplicate Line', onSelect: () => editorRef.current?.duplicateLine() },
        { id: 'move-up', label: 'Move Line Up', onSelect: () => editorRef.current?.moveLineUp() },
        { id: 'move-down', label: 'Move Line Down', onSelect: () => editorRef.current?.moveLineDown() },
        { id: 'join', label: 'Join Lines', onSelect: () => applyTransform('Join Lines', (t) => joinLines(t, ' ')) },
        { id: 'split', label: 'Split Lines on Comma', onSelect: () => applyTransform('Split Lines', (t) => splitLinesByDelimiter(t, ',')) },
        { id: 'sort-asc', label: 'Sort Ascending', onSelect: () => applyTransform('Sort Ascending', (t) => sortLines(t, 'asc')) },
        { id: 'sort-desc', label: 'Sort Descending', onSelect: () => applyTransform('Sort Descending', (t) => sortLines(t, 'desc')) },
        { id: 'sort-num', label: 'Sort Numerically', onSelect: () => applyTransform('Sort Numerically', (t) => sortLines(t, 'numeric')) },
        { id: 'rm-dup', label: 'Remove Duplicate Lines', onSelect: () => applyTransform('Remove Duplicates', removeDuplicateLines) },
        { id: 'rm-empty', label: 'Remove Empty Lines', onSelect: () => applyTransform('Remove Empty Lines', removeEmptyLines) },
        { id: 'trim', label: 'Trim Trailing Whitespace', onSelect: () => applyTransform('Trim Whitespace', trimTrailingWhitespace) },
      ],
    },
    {
      id: 'search',
      label: t('menu.search'),
      items: [
        { id: 'find', label: 'Find…', shortcut: 'Ctrl F', onSelect: () => searchState.setFindOpen(true, false) },
        { id: 'replace', label: 'Replace…', shortcut: 'Ctrl H', onSelect: () => searchState.setFindOpen(true, true) },
        { id: 'find-files', label: 'Find in Files…', shortcut: 'Ctrl Shift F', onSelect: () => searchState.setResultsPanelOpen(true, 'find_in_files') },
        { id: 'sep-s1', type: 'separator' },
        { id: 'next-hit', label: 'Next Match', shortcut: 'F3', onSelect: () => jumpToMatchIndex(searchState.activeMatchIndex + 1) },
        { id: 'prev-hit', label: 'Previous Match', shortcut: 'Shift F3', onSelect: () => jumpToMatchIndex(searchState.activeMatchIndex - 1) },
        { id: 'quick-open', label: 'Quick Open File…', shortcut: 'Ctrl P', onSelect: () => setQuickOpenOpen(true) },
        { id: 'goto', label: 'Go to Line…', shortcut: 'Ctrl G', onSelect: () => setGotoOpen(true) },
        { id: 'palette', label: 'Command Palette', shortcut: 'Ctrl Shift P', onSelect: () => setPaletteOpen(true) },
      ],
    },
    {
      id: 'view',
      label: t('menu.view'),
      items: [
        { id: 'toggle-sb', label: sidebarVisible ? 'Hide Sidebar' : 'Show Sidebar', onSelect: () => setSidebarVisible(!sidebarVisible) },
        { id: 'toggle-tb', label: toolbarVisible ? 'Hide Toolbar' : 'Show Toolbar', onSelect: () => setToolbarVisible(!toolbarVisible) },
        { id: 'toggle-hist', label: 'Toggle Undo History Panel', onSelect: () => setHistoryPanelOpen(!historyPanelOpen) },
        { id: 'toggle-term', label: 'Toggle Terminal', shortcut: 'Ctrl `', onSelect: () => setTerminalOpen(!terminalOpen) },
        { id: 'toggle-md', label: 'Toggle Markdown Preview', shortcut: 'Ctrl Shift V', isDisabled: !activeTab, onSelect: () => setMarkdownPreviewOpen(!markdownPreviewOpen) },
        { id: 'toggle-hex', label: 'Toggle Hex Viewer', isDisabled: !activeTab, onSelect: () => void handleToggleHexViewer() },
        { id: 'sep-vsplit', type: 'separator' },
        { id: 'split-right', label: 'Split Right', shortcut: 'Ctrl \\', isDisabled: !activeTab, onSelect: () => setSplitMode('horizontal') },
        { id: 'split-down', label: 'Split Down', isDisabled: !activeTab, onSelect: () => setSplitMode('vertical') },
        { id: 'clone-tab', label: 'Clone Tab to Split', isDisabled: !activeTab, onSelect: () => cloneActiveToSplit('horizontal') },
        { id: 'close-split', label: 'Close Split', isDisabled: splitMode === 'none', onSelect: () => setSplitMode('none') },
        { id: 'compare-saved', label: 'Compare with Saved', isDisabled: !activeTab, onSelect: () => handleCompareSaved() },
        { id: 'sep-v1', type: 'separator' },
        { id: 'wrap', label: 'Toggle Word Wrap', isDisabled: !activeTab, onSelect: () => activeTab && toggleTabOption(activeTab.id, 'wordWrap') },
        { id: 'ws', label: 'Toggle Whitespace', isDisabled: !activeTab, onSelect: () => activeTab && toggleTabOption(activeTab.id, 'showWhitespace') },
        { id: 'mm', label: 'Toggle Minimap', isDisabled: !activeTab, onSelect: () => activeTab && toggleTabOption(activeTab.id, 'showMinimap') },
        { id: 'spell', label: 'Toggle Spell Check', isDisabled: !activeTab, onSelect: () => activeTab && toggleTabOption(activeTab.id, 'spellCheck') },
        { id: 'sep-v2', type: 'separator' },
        {
          id: 'dark',
          label: 'Theme: Dark',
          onSelect: () => {
            setTheme('dark');
            updateSettings({ theme: 'dark' });
          },
        },
        {
          id: 'light',
          label: 'Theme: Light',
          onSelect: () => {
            setTheme('light');
            updateSettings({ theme: 'light' });
          },
        },
        {
          id: 'amoled',
          label: 'Theme: AMOLED Black',
          onSelect: () => {
            setTheme('amoled');
            updateSettings({ theme: 'amoled' });
          },
        },
      ],
    },
    {
      id: 'encoding',
      label: t('menu.encoding'),
      items: ENCODING_OPTIONS.map((opt) => ({
        id: opt.id,
        label: opt.label,
        isDisabled: !activeTab,
        onSelect: () => activeTab && setTabEncoding(activeTab.id, opt.id),
      })),
    },
    {
      id: 'language',
      label: t('menu.language'),
      items: availableLanguages.map((lang) => ({
        id: lang.id,
        label: lang.label,
        isDisabled: !activeTab,
        onSelect: () => activeTab && setTabLanguage(activeTab.id, lang.id),
      })),
    },
    {
      id: 'tools',
      label: t('menu.tools'),
      items: [
        { id: 'upper', label: 'UPPERCASE', onSelect: () => applyTransform('UPPERCASE', (t) => convertCase(t, 'upper')) },
        { id: 'lower', label: 'lowercase', onSelect: () => applyTransform('lowercase', (t) => convertCase(t, 'lower')) },
        { id: 'camel', label: 'camelCase', onSelect: () => applyTransform('camelCase', (t) => convertCase(t, 'camel')) },
        { id: 'snake', label: 'snake_case', onSelect: () => applyTransform('snake_case', (t) => convertCase(t, 'snake')) },
        { id: 'sep-t1', type: 'separator' },
        { id: 'b64-e', label: 'Base64 Encode', onSelect: () => applyTransform('Base64 Encode', (t) => encodeDecodeText(t, 'base64-encode')) },
        { id: 'b64-d', label: 'Base64 Decode', onSelect: () => applyTransform('Base64 Decode', (t) => encodeDecodeText(t, 'base64-decode')) },
        { id: 'json-p', label: 'Format JSON', onSelect: () => applyTransform('Format JSON', (t) => formatDocumentText(t, 'json-pretty')) },
        { id: 'json-m', label: 'Minify JSON', onSelect: () => applyTransform('Minify JSON', (t) => formatDocumentText(t, 'json-minify')) },
        { id: 'xml-p', label: 'Format XML / HTML', onSelect: () => applyTransform('Format XML/HTML', (t) => formatDocumentText(t, 'xml-pretty')) },
        { id: 'sep-emmet', type: 'separator' },
        { id: 'emmet-expand', label: 'Emmet: Expand Abbreviation', shortcut: 'Ctrl E', isDisabled: !activeTab, onSelect: () => handlersRef.current['emmet.expand']?.() },
        { id: 'emmet-wrap', label: 'Emmet: Wrap with Abbreviation…', isDisabled: !activeTab, onSelect: () => setEmmetWrapModalOpen(true) },
        { id: 'emmet-mode', label: 'Emmet: Abbreviation Mode', shortcut: 'Alt E', isDisabled: !activeTab, onSelect: () => handlersRef.current['emmet.enterMode']?.() },
        { id: 'sep-t2', type: 'separator' },
        { id: 'md5', label: 'Insert MD5 Hash', onSelect: () => void applyHash('md5') },
        { id: 'sha1', label: 'Insert SHA-1 Hash', onSelect: () => void applyHash('sha1') },
        { id: 'sha256', label: 'Insert SHA-256 Hash', onSelect: () => void applyHash('sha256') },
        { id: 'ts', label: 'Insert Timestamp', onSelect: () => editorRef.current?.insertText(formatCurrentTimestamp()) },
      ],
    },
    {
      id: 'help',
      label: t('menu.help'),
      items: [
        // [OPTIMASI-#9] Surface interactive Keyboard Shortcuts & About entries directly in Help menu.
        {
          id: 'shortcuts',
          label: 'Keyboard Shortcuts',
          shortcut: formatShortcutDisplay(
            effectiveBindings.bindings.find((b) => b.command.id === 'settings.openKeybindings')?.shortcut ?? 'Ctrl+/',
          ),
          onSelect: () => openSettings('keybindings'),
        },
        { id: 'about', label: 'About NotepadPeak v0.1.0', onSelect: () => openSettings('about') },
      ],
    },
  ];

  const menuBarItems: MenuBarMenu[] = rawMenuBarItems.map((menu) => {
    if (menu.id === 'help') return menu;
    return {
      ...menu,
      items: menu.items.map((entry) => {
        if ('type' in entry && entry.type === 'separator') return entry;
        if (menu.id === 'file' && entry.id === 'settings') return entry;
        if (!('onSelect' in entry) || !entry.onSelect) return entry;
        const originalOnSelect = entry.onSelect;
        return {
          ...entry,
          onSelect: () => runWorkspaceAction(originalOnSelect),
        };
      }),
    };
  });

  // [OPTIMASI-#9] Synchronize dynamic user shortcut lookup cleanly across UI controls.
  const shortcutFor = (cmdId: string): string | undefined => {
    const raw = effectiveBindings.bindings.find((b) => b.command.id === cmdId)?.shortcut;
    return raw ? formatShortcutDisplay(raw) : undefined;
  };

  const paletteCommands: CommandPaletteItem[] = useMemo(
    () =>
      effectiveBindings.bindings.map((b) => ({
        id: b.command.id,
        title: b.command.title,
        group: b.command.group,
        shortcut: b.shortcut ? formatShortcutDisplay(b.shortcut) : undefined,
        keywords: b.command.keywords,
        onSelect: () => {
          setRecentCommandIds(recordRecentCommand(b.command.id));
          handlersRef.current[b.command.id]?.();
        },
      })),
    [effectiveBindings.bindings],
  );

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
        group: 'OPEN TABS',
        shortcut: getLanguageDisplayName(tab.language),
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
        group: 'WORKSPACE FILES',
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
        group: 'RECENT FILES',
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
    <div className={styles.shell} data-testid="notepadpeak-shell">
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
      {/* [OPTIMASI-#8] Use data-tauri-drag-region="deep" so Tauri 2.13 drag/dblclick works across brandGroup, logo, and titleCenter while skipping interactive controls */}
      <header className={styles.titlebar} data-tauri-drag-region="deep">
        <div className={styles.brandGroup} data-tauri-drag-region="deep">
          <div className={styles.logo} data-tauri-drag-region="deep" aria-hidden="true">
            <BrandLogo size={22} />
          </div>
          <MenuBar menus={menuBarItems} />
        </div>
        <span className={styles.titleCenter} data-tauri-drag-region="deep">
          {activeTab ? `${activeTab.title}${activeTab.isDirty ? ' ●' : ''} · NotepadPeak` : 'NotepadPeak'}
        </span>
        <div className={styles.windowControls} data-tauri-drag-region="false">
          <IconButton icon="minimize" label="Minimize window" onPress={() => void minimizeAppWindow()} />
          <IconButton icon="maximize" label="Maximize window" onPress={() => void toggleMaximizeAppWindow()} />
          <IconButton icon="close" label="Close window" tone="danger" onPress={() => void handleCloseMainWindow()} />
        </div>
      </header>

      <Presence present={toolbarVisible} variant="collapse" duration="fast">
        <div className={styles.toolbar}>
          <Tooltip content="New File" shortcut={shortcutFor('file.new')}>
            <IconButton icon="file-plus" label="New File" onPress={() => runWorkspaceAction(() => newTab())} />
          </Tooltip>
          <Tooltip content="Open File" shortcut={shortcutFor('file.open')}>
            <IconButton icon="folder-open" label="Open File" onPress={() => runWorkspaceAction(() => void handleOpenFile())} />
          </Tooltip>
          <Tooltip content="Save" shortcut={shortcutFor('file.save')}>
            <IconButton
              icon="save"
              label="Save"
              isDisabled={!activeTab}
              onPress={() => runWorkspaceAction(() => activeTab && void handleSaveTab(activeTab.id))}
            />
          </Tooltip>
          <Divider orientation="vertical" />
          <Tooltip content="Undo" shortcut="Ctrl Z">
            <IconButton
              icon="undo"
              label="Undo"
              isDisabled={!activeTab}
              onPress={() => runWorkspaceAction(() => editorRef.current?.undo())}
            />
          </Tooltip>
          <Tooltip content="Redo" shortcut="Ctrl Y">
            <IconButton
              icon="redo"
              label="Redo"
              isDisabled={!activeTab}
              onPress={() => runWorkspaceAction(() => editorRef.current?.redo())}
            />
          </Tooltip>
          <Divider orientation="vertical" />
          <Tooltip content="Toggle Sidebar">
            <IconButton
              icon="panel-left"
              label="Toggle Sidebar"
              isActive={sidebarVisible}
              onPress={() => runWorkspaceAction(() => setSidebarVisible(!sidebarVisible))}
            />
          </Tooltip>
          <Tooltip content="Find" shortcut="Ctrl F">
            <IconButton
              icon="search"
              label="Find in file"
              isActive={searchState.findOpen}
              onPress={() => runWorkspaceAction(() => searchState.setFindOpen(!searchState.findOpen, false))}
            />
          </Tooltip>
          <Tooltip content="Search Results" shortcut="Ctrl Shift F">
            <IconButton
              icon="panel-bottom"
              label="Toggle Search Panel"
              isActive={searchState.resultsPanelOpen}
              onPress={() => runWorkspaceAction(() => searchState.setResultsPanelOpen(!searchState.resultsPanelOpen))}
            />
          </Tooltip>
          <Tooltip content="Word Wrap">
            <IconButton
              icon="code"
              label="Toggle Word Wrap"
              isActive={activeTab?.wordWrap ?? false}
              isDisabled={!activeTab}
              onPress={() => runWorkspaceAction(() => activeTab && toggleTabOption(activeTab.id, 'wordWrap'))}
            />
          </Tooltip>
          <Tooltip content="Undo History">
            <IconButton
              icon="columns"
              label="Undo History Panel"
              isActive={historyPanelOpen}
              onPress={() => runWorkspaceAction(() => setHistoryPanelOpen(!historyPanelOpen))}
            />
          </Tooltip>
          <Tooltip content="Terminal" shortcut="Ctrl `">
            <IconButton
              icon="terminal"
              label="Toggle Terminal"
              isActive={terminalOpen}
              onPress={() => runWorkspaceAction(() => setTerminalOpen(!terminalOpen))}
            />
          </Tooltip>
          <Tooltip content="Command Palette" shortcut="Ctrl Shift P">
            <IconButton icon="command" label="Command Palette" onPress={() => setPaletteOpen(true)} />
          </Tooltip>
          <Tooltip content="Settings" shortcut="Ctrl ,">
            <IconButton
              icon="settings"
              label="Settings"
              isActive={settingsOpen}
              onPress={() => (settingsOpen ? closeSettings() : openSettings('appearance'))}
            />
          </Tooltip>

          <div className={styles.spacer} />

          <div className={styles.toolbarMeta}>
            {(() => {
              const themeLabel =
                resolvedTheme === 'dark'
                  ? t('settings.appearance.themeDark')
                  : resolvedTheme === 'light'
                    ? t('settings.appearance.themeLight')
                    : t('settings.appearance.themeAmoled');
              return (
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={`Cycle theme: ${themeLabel}`}
                  onClick={() => {
                    const next =
                      resolvedTheme === 'dark' ? 'light' : resolvedTheme === 'light' ? 'amoled' : 'dark';
                    setTheme(next);
                    updateSettings({ theme: next });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      const next =
                        resolvedTheme === 'dark' ? 'light' : resolvedTheme === 'light' ? 'amoled' : 'dark';
                      setTheme(next);
                      updateSettings({ theme: next });
                    }
                  }}
                  className={styles.pointerTrigger}
                >
                  <Badge>{themeLabel}</Badge>
                </div>
              );
            })()}
            <Popover
              trigger={
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Choose accent color"
                  className={styles.pointerTrigger}
                >
                  <Badge tone="accent">Accent</Badge>
                </div>
              }
              content={
                <AccentSwatchPicker
                  options={ACCENT_PRESETS.map((p) => ({ value: p.value, label: p.label }))}
                  value={accent}
                  onChange={(val) => {
                    setAccent(val);
                    updateSettings({ accentColor: val });
                  }}
                />
              }
            />
          </div>
        </div>
      </Presence>

      <main id="main-editor" tabIndex={-1} className={styles.workspace}>
        {settingsOpen ? (
          <Suspense fallback={<div className={styles.suspenseFallback}><Spinner /></div>}>
            <SettingsView
              onOpenConfigFile={(kind) => void handleOpenConfigFile(kind)}
              onClose={closeSettings}
            />
          </Suspense>
        ) : (
        <SplitPane orientation="horizontal">
          {sidebarVisible ? (
            <>
              <SplitPanel defaultSize={264} minSize={180} maxSize={420}>
                <aside className={styles.sidebar}>
                  <div className={styles.sidebarHeader}>
                    <span>{t('explorer.title')}</span>
                    <div className={styles.sidebarActions}>
                      <IconButton
                        icon="plus"
                        size="sm"
                        label={t('explorer.newFile')}
                        onPress={() => setFsModal({ kind: 'new_file', basePath: resolveFsBaseDir(), value: '' })}
                      />
                      <IconButton
                        icon="folder-open"
                        size="sm"
                        label={t('explorer.openFolder')}
                        onPress={() => void handleOpenFolder()}
                      />
                    </div>
                  </div>
                  <SearchField
                    label={t('explorer.filterLabel')}
                    placeholder={t('explorer.filterPlaceholder')}
                    shortcutHint="Ctrl P"
                    showIcon={false}
                    value={treeFilter}
                    onChange={setTreeFilter}
                  />
                  <ContextMenu items={explorerContextItems}>
                    <div ref={treeContainerRef} className={styles.treeHost}>
                      <Tree
                        ariaLabel="Explorer"
                        nodes={explorerNodes}
                        expandedIds={expandedTreeIds}
                        onExpandedChange={setExpandedTreeIds}
                        selectedId={selectedTreeId ?? activeTabId ?? undefined}
                        onSelect={(id) => void handleSelectTreeNode(id)}
                        height={treeHeight}
                      />
                    </div>
                  </ContextMenu>
                </aside>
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
                    emmetEnabled={settings.emmetEnabled}
                    markdownPreviewOpen={markdownPreviewOpen}
                    symbols={symbolBreadcrumbs}
                    onJumpToLine={(line) => editorRef.current?.gotoLine(line)}
                    onToggleMarkdownPreview={() => setMarkdownPreviewOpen((v) => !v)}
                    onFormatJson={() => applyTransform('Format JSON', (txt) => formatDocumentText(txt, 'json-pretty'))}
                    onExpandEmmet={() => handlersRef.current['emmet.expand']?.()}
                  />

                  {activeTab.isHugeFile ? (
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
                            onClose={() => setHexState({ open: false, bytes: [], totalBytes: 0 })}
                          />
                        </Suspense>
                      ) : diffTarget ? (
                        <Suspense fallback={<div className={styles.suspenseFallback}><Spinner /></div>}>
                          <DiffViewer
                            leftLabel={diffTarget.leftLabel}
                            rightLabel={diffTarget.rightLabel}
                            leftText={diffTarget.leftText}
                            rightText={diffTarget.rightText}
                            fontSize={settings.fontSize}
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
                                      bookmarks={activeTab.bookmarks}
                                      onChange={(next) => updateContent(activeTab.id, next)}
                                      onCursorChange={(ln, col, selCount, selChars) =>
                                        updateCursor(activeTab.id, ln, col, selCount, selChars)
                                      }
                                      onBreadcrumbsChange={setSymbolBreadcrumbs}
                                      onToggleBookmark={(ln) => toggleBookmark(activeTab.id, ln)}
                                      onZoomDelta={(delta) => adjustZoom(activeTab.id, delta)}
                                    />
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
                                  </div>
                                </ContextMenu>
                              </SplitPanel>

                              {historyPanelOpen ? (
                                <>
                                  <SplitHandle orientation="horizontal" />
                                  <SplitPanel defaultSize={260} minSize={180} maxSize={400}>
                                    <UndoHistoryPanel
                                      entries={activeTab.history}
                                      activeIndex={activeTab.historyIndex}
                                      onRestore={(idx) => restoreHistoryEntry(activeTab.id, idx)}
                                    />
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
                                          Switch tab ▾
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

                    {searchState.resultsPanelOpen ? (
                      <>
                        <SplitHandle orientation="vertical" />
                        <SplitPanel defaultSize={204} minSize={120}>
                          <SearchResultsPanel
                            onRunSearch={() => void handleRunWorkspaceSearch()}
                            onRunReplaceAll={() => setConfirmReplaceOpen(true)}
                            onCancel={() => void cancelSearchRef.current?.()}
                            onJumpToHit={(fp, ln, col) => void handleJumpToHit(fp, ln, col)}
                            onClose={() => searchState.setResultsPanelOpen(false)}
                            isReplacing={isReplacing}
                          />
                        </SplitPanel>
                      </>
                    ) : null}

                    {terminalOpen ? (
                      <>
                        <SplitHandle orientation="vertical" />
                        <SplitPanel defaultSize={210} minSize={120}>
                          <Suspense fallback={<div className={styles.suspenseFallback}><Spinner /></div>}>
                            <TerminalPanel
                              shell={settings.terminalShell}
                              cwd={workspaceRoot}
                              fontSize={settings.terminalFontSize}
                              onClose={() => setTerminalOpen(false)}
                            />
                          </Suspense>
                        </SplitPanel>
                      </>
                    ) : null}
                  </SplitPane>
                </>
              ) : (
                <WelcomeView
                  recentFiles={recentFiles}
                  onNewFile={() => newTab()}
                  onOpenFile={() => void handleOpenFile()}
                  onOpenFolder={() => void handleOpenFolder()}
                  onOpenRecent={(entry) => void handleOpenRecent(entry)}
                />
              )}
            </div>
          </SplitPanel>
        </SplitPane>
        )}
      </main>

      <StatusBar
        left={
          <span>
            {splitMode !== 'none' ? t('statusBar.splitView') : ''}
            {activeTab
              ? `⎇ ${gitBranch} · ${
                  activeTab.isHugeFile
                    ? t('statusBar.hugeReadOnly')
                    : activeTab.isDirty
                      ? t('statusBar.unsaved')
                      : t('statusBar.saved')
                } · ${formatBytes(activeTab.sizeBytes)}`
              : `⎇ ${gitBranch} · ${t('statusBar.ready')}`}
          </span>
        }
        right={
          activeTab ? (
            <div className={styles.statusRight}>
              <span>
                Ln {activeTab.cursorLine}, Col {activeTab.cursorCol}
                {activeTab.selectionChars > 0 ? ` (${activeTab.selectionChars} sel)` : ''}
                {activeTab.selectionCount > 1 ? ` · ${activeTab.selectionCount} cursors` : ''}
              </span>
              <span>
                {activeTab.useSpaces ? 'Spaces' : 'Tabs'}: {activeTab.indentSize}
              </span>
              <Popover
                placement="top"
                trigger={
                  <span role="button" tabIndex={0} className={styles.statusBtn} data-testid="quick-actions-btn">
                    {t('statusBar.quickActions')} ▾
                  </span>
                }
                content={
                  <Menu
                    ariaLabel="Quick Actions"
                    items={[
                      {
                        id: 'qa-json',
                        label: 'Format JSON',
                        onSelect: () => runWorkspaceAction(() => applyTransform('Format JSON', (t) => formatDocumentText(t, 'json-pretty'))),
                      },
                      {
                        id: 'qa-xml',
                        label: 'Format XML / HTML',
                        onSelect: () => runWorkspaceAction(() => applyTransform('Format XML/HTML', (t) => formatDocumentText(t, 'xml-pretty'))),
                      },
                      {
                        id: 'qa-emmet',
                        label: 'Emmet: Expand Abbreviation',
                        shortcut: 'Ctrl E',
                        onSelect: () => handlersRef.current['emmet.expand']?.(),
                      },
                      {
                        id: 'qa-wrap',
                        label: 'Emmet: Wrap with Abbreviation…',
                        onSelect: () => runWorkspaceAction(() => setEmmetWrapModalOpen(true)),
                      },
                      { id: 'qa-sep', type: 'separator' },
                      {
                        id: 'qa-upper',
                        label: 'UPPERCASE',
                        onSelect: () => runWorkspaceAction(() => applyTransform('UPPERCASE', (t) => convertCase(t, 'upper'))),
                      },
                      {
                        id: 'qa-camel',
                        label: 'camelCase',
                        onSelect: () => runWorkspaceAction(() => applyTransform('camelCase', (t) => convertCase(t, 'camel'))),
                      },
                      {
                        id: 'qa-b64',
                        label: 'Base64 Encode',
                        onSelect: () => runWorkspaceAction(() => applyTransform('Base64 Encode', (t) => encodeDecodeText(t, 'base64-encode'))),
                      },
                      {
                        id: 'qa-trim',
                        label: 'Trim Trailing Whitespace',
                        onSelect: () => runWorkspaceAction(() => applyTransform('Trim Whitespace', trimTrailingWhitespace)),
                      },
                    ]}
                  />
                }
              />
              <Popover
                placement="top"
                trigger={
                  <span role="button" tabIndex={0} className={styles.statusBtn}>
                    {ENCODING_OPTIONS.find((e) => e.id === activeTab.encoding)?.label ?? activeTab.encoding}
                  </span>
                }
                content={
                  <Menu
                    ariaLabel="Encoding"
                    items={ENCODING_OPTIONS.map((opt) => ({
                      id: opt.id,
                      label: opt.label,
                      onSelect: () => runWorkspaceAction(() => setTabEncoding(activeTab.id, opt.id)),
                    }))}
                  />
                }
              />
              <Popover
                placement="top"
                trigger={
                  <span role="button" tabIndex={0} className={styles.statusBtn}>
                    {activeTab.eol}
                  </span>
                }
                content={
                  <Menu
                    ariaLabel="Line Ending"
                    items={EOL_OPTIONS.map((eol) => ({
                      id: eol,
                      label: eol,
                      onSelect: () => runWorkspaceAction(() => setTabEol(activeTab.id, eol)),
                    }))}
                  />
                }
              />
              <Popover
                placement="top-end"
                trigger={
                  <span role="button" tabIndex={0} className={styles.statusBtn}>
                    {getLanguageDisplayName(activeTab.language)}
                  </span>
                }
                content={
                  <Menu
                    ariaLabel="Language"
                    items={availableLanguages.map((lang) => ({
                      id: lang.id,
                      label: lang.label,
                      onSelect: () => runWorkspaceAction(() => setTabLanguage(activeTab.id, lang.id)),
                    }))}
                  />
                }
              />
              <span>{activeTab.zoomPct}%</span>
            </div>
          ) : (
            <span>{t('statusBar.pressPalette')}</span>
          )
        }
      />

      <CommandPalette
        isOpen={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        items={paletteCommands}
        recentIds={recentCommandIds}
        placeholder={t('palette.placeholder')}
        footerHints={{
          nav: t('palette.navHint'),
          run: t('palette.runHint'),
          close: t('palette.closeHint'),
        }}
      />

      <CommandPalette
        isOpen={quickOpenOpen}
        onClose={() => setQuickOpenOpen(false)}
        items={quickOpenItems}
        ariaLabel="Quick Open File"
        placeholder={t('palette.quickOpenPlaceholder')}
        emptyMessage={t('palette.quickOpenEmpty')}
        footerHints={{
          nav: t('palette.navHint'),
          run: t('palette.openHint'),
          close: t('palette.closeHint'),
        }}
      />

      <Modal
        isOpen={emmetWrapModalOpen}
        onClose={() => setEmmetWrapModalOpen(false)}
        title={t('modals.emmetWrapTitle')}
        width={380}
        footer={
          <>
            <Button onPress={() => setEmmetWrapModalOpen(false)}>{t('modals.cancel')}</Button>
            <Button
              variant="primary"
              isDisabled={!emmetWrapAbbr.trim()}
              onPress={() => {
                editorRef.current?.wrapWithEmmet(emmetWrapAbbr);
                setEmmetWrapModalOpen(false);
              }}
            >
              {t('modals.wrap')}
            </Button>
          </>
        }
      >
        <TextField
          label={t('modals.emmetAbbrLabel')}
          placeholder="div.card>p"
          autoFocus
          value={emmetWrapAbbr}
          onChange={setEmmetWrapAbbr}
          onEnter={() => {
            if (!emmetWrapAbbr.trim()) return;
            editorRef.current?.wrapWithEmmet(emmetWrapAbbr);
            setEmmetWrapModalOpen(false);
          }}
        />
      </Modal>

      <Modal
        isOpen={gotoOpen}
        onClose={() => setGotoOpen(false)}
        title={t('modals.gotoLineTitle')}
        width={340}
        footer={
          <>
            <Button onPress={() => setGotoOpen(false)}>{t('modals.cancel')}</Button>
            <Button
              variant="primary"
              onPress={() => {
                editorRef.current?.gotoLine(gotoLineNum);
                setGotoOpen(false);
              }}
            >
              {t('modals.jump')}
            </Button>
          </>
        }
      >
        <NumberField
          label={t('modals.lineNumber')}
          value={gotoLineNum}
          min={1}
          autoFocus
          onChange={setGotoLineNum}
          onEnter={() => {
            editorRef.current?.gotoLine(gotoLineNum);
            setGotoOpen(false);
          }}
        />
      </Modal>

      <Modal
        isOpen={Boolean(pendingCloseTab)}
        onClose={() => setPendingCloseTabId(null)}
        title={pendingCloseTab ? t('modals.saveChangesTitle', { title: pendingCloseTab.title }) : ''}
        footer={
          <>
            <Button
              onPress={() => {
                if (pendingCloseTab) closeTab(pendingCloseTab.id);
                setPendingCloseTabId(null);
              }}
            >
              {t('modals.dontSave')}
            </Button>
            <Button onPress={() => setPendingCloseTabId(null)}>{t('modals.cancel')}</Button>
            <Button
              variant="primary"
              onPress={async () => {
                if (pendingCloseTab) {
                  const ok = await handleSaveTab(pendingCloseTab.id);
                  if (ok) {
                    closeTab(pendingCloseTab.id);
                    setPendingCloseTabId(null);
                  }
                }
              }}
            >
              {t('modals.save')}
            </Button>
          </>
        }
      >
        {t('modals.saveChangesBody')}
      </Modal>

      <Modal
        isOpen={Boolean(fsModal)}
        onClose={() => setFsModal(null)}
        title={
          fsModal?.kind === 'new_file'
            ? t('modals.newFileTitle')
            : fsModal?.kind === 'new_folder'
              ? t('modals.newFolderTitle')
              : t('modals.renameTitle')
        }
        width={380}
        footer={
          <>
            <Button onPress={() => setFsModal(null)}>{t('modals.cancel')}</Button>
            <Button
              variant="primary"
              isDisabled={!fsModal?.value.trim()}
              onPress={() => void submitFsModal()}
            >
              {t('modals.confirm')}
            </Button>
          </>
        }
      >
        {fsModal ? (
          <TextField
            label={t('modals.nameLabel')}
            placeholder="example.ts"
            autoFocus
            value={fsModal.value}
            onChange={(val) => setFsModal((prev) => (prev ? { ...prev, value: val } : null))}
            onEnter={() => void submitFsModal()}
          />
        ) : null}
      </Modal>

      <Modal
        isOpen={confirmReplaceOpen}
        onClose={() => {
          if (!isReplacing) setConfirmReplaceOpen(false);
        }}
        title={t('modals.replaceTitle')}
        width={420}
        footer={
          <>
            <Button isDisabled={isReplacing} onPress={() => setConfirmReplaceOpen(false)}>
              {t('modals.cancel')}
            </Button>
            <Button
              variant="danger"
              isLoading={isReplacing}
              onPress={() => void handleReplaceInFiles()}
            >
              {t('modals.replaceAll')}
            </Button>
          </>
        }
      >
        Replace all matches of &ldquo;{searchState.query}&rdquo; with &ldquo;
        {searchState.replacement || '<empty>'}&rdquo; in{' '}
        {searchState.scope === 'current_file'
          ? activeTab?.title ?? 'current file'
          : searchState.scope === 'open_tabs'
            ? `${tabs.length} open tab(s)`
            : searchState.folderPath || 'workspace folder'}
        ?
      </Modal>
    </div>
  );
}

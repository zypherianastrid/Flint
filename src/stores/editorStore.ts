import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { nanoid } from 'nanoid';
import type { FileEncoding, LineEnding } from '../core/ipc';
import type { SessionSnapshot } from '../core/config/sessionService';
import { detectLanguageId, replaceFilenameExtensionForLanguage } from '../features/editor/languages';

export interface UndoEntry {
  id: string;
  timestamp: number;
  label: string;
  content: string;
}

export interface DocumentTab {
  id: string;
  path: string | null;
  title: string;
  content: string;
  savedContent: string;
  isDirty: boolean;
  isPinned: boolean;
  encoding: FileEncoding;
  eol: LineEnding;
  language: string;
  indentSize: number;
  useSpaces: boolean;
  wordWrap: boolean;
  showWhitespace: boolean;
  showMinimap: boolean;
  spellCheck: boolean;
  cursorLine: number;
  cursorCol: number;
  selectionCount: number;
  selectionChars: number;
  zoomPct: number;
  sizeBytes: number;
  isHugeFile: boolean;
  isBinary: boolean;
  bookmarks: number[];
  history: UndoEntry[];
  historyIndex: number;
}

export interface RecentFileEntry {
  path: string;
  title: string;
  folder: string;
}

export type SplitMode = 'none' | 'horizontal' | 'vertical';

export interface DiffTarget {
  leftLabel: string;
  rightLabel: string;
  leftText: string;
  rightText: string;
}

const LARGE_TEXT_THRESHOLD = 65_536;
const LARGE_HISTORY_THRESHOLD = 262_144;
const SESSION_PERSIST_MAX_CHARS = 512_000;

/** Computes UTF-8 byte length without allocating an entire Uint8Array for multi-MB buffers. */
export function fastUtf8ByteLength(text: string): number {
  if (text.length <= LARGE_TEXT_THRESHOLD) {
    return new TextEncoder().encode(text).byteLength;
  }
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export interface EditorStoreState {
  tabs: DocumentTab[];
  activeTabId: string | null;
  secondaryTabId: string | null;
  splitMode: SplitMode;
  focusedPane: 'primary' | 'secondary';
  diffTarget: DiffTarget | null;
  workspaceRoot: string | null;
  sidebarVisible: boolean;
  toolbarVisible: boolean;
  historyPanelOpen: boolean;
  recentFiles: RecentFileEntry[];
  newTab: (opts?: { title?: string; content?: string; path?: string | null }) => string;
  openDocument: (doc: {
    path: string | null;
    title: string;
    content: string;
    encoding: FileEncoding;
    eol: LineEnding;
    sizeBytes: number;
    isHugeFile: boolean;
    isBinary?: boolean;
  }) => string;
  replaceTabContentFromRead: (id: string, doc: {
    content: string;
    encoding: FileEncoding;
    eol: LineEnding;
    sizeBytes: number;
    isHugeFile: boolean;
    isBinary: boolean;
  }) => void;
  setActiveTab: (id: string) => void;
  setSecondaryTab: (id: string | null) => void;
  setSplitMode: (mode: SplitMode, tabId?: string | null) => void;
  setFocusedPane: (pane: 'primary' | 'secondary') => void;
  cloneActiveToSplit: (mode?: 'horizontal' | 'vertical') => void;
  setDiffTarget: (target: DiffTarget | null) => void;
  setWorkspaceRoot: (root: string | null) => void;
  exportSessionSnapshot: () => SessionSnapshot;
  hydrateSessionSnapshot: (snapshot: SessionSnapshot) => void;
  updateContent: (id: string, content: string, historyLabel?: string) => void;
  markBufferDirtyMeta: (id: string, isDirty: boolean, sizeBytes: number) => void;
  markSaved: (id: string, path: string, title: string, content: string) => void;
  closeTab: (id: string) => void;
  closeOtherTabs: (id: string) => void;
  closeTabsToRight: (id: string) => void;
  closeSavedTabs: () => void;
  togglePin: (id: string) => void;
  reorderTabs: (fromIndex: number, toIndex: number) => void;
  setTabLanguage: (
    id: string,
    language: string,
    options?: { title?: string; path?: string | null },
  ) => void;
  setTabEncoding: (id: string, encoding: FileEncoding) => void;
  setTabEol: (id: string, eol: LineEnding) => void;
  setTabIndent: (id: string, indentSize: number, useSpaces: boolean) => void;
  toggleTabOption: (id: string, key: 'wordWrap' | 'showWhitespace' | 'showMinimap' | 'spellCheck') => void;
  updateCursor: (id: string, line: number, col: number, selectionCount: number, selectionChars: number) => void;
  adjustZoom: (id: string, deltaPct: number) => void;
  toggleBookmark: (id: string, line: number) => void;
  restoreHistoryEntry: (id: string, index: number) => void;
  setSidebarVisible: (visible: boolean) => void;
  setToolbarVisible: (visible: boolean) => void;
  setHistoryPanelOpen: (open: boolean) => void;
  reset: () => void;
}

function createInitialTab(opts?: {
  path?: string | null;
  title?: string;
  content?: string;
  encoding?: FileEncoding;
  eol?: LineEnding;
  sizeBytes?: number;
  isHugeFile?: boolean;
  isBinary?: boolean;
}): DocumentTab {
  const title = opts?.title ?? 'untitled-1.txt';
  const content = opts?.content ?? '';
  const id = nanoid(8);
  return {
    id,
    path: opts?.path ?? null,
    title,
    content,
    savedContent: content,
    isDirty: false,
    isPinned: false,
    encoding: opts?.encoding ?? 'utf8',
    eol: opts?.eol ?? 'LF',
    language: detectLanguageId(title, content),
    indentSize: 2,
    useSpaces: true,
    wordWrap: false,
    showWhitespace: false,
    showMinimap: true,
    spellCheck: false,
    cursorLine: 1,
    cursorCol: 1,
    selectionCount: 1,
    selectionChars: 0,
    zoomPct: 100,
    sizeBytes: opts?.sizeBytes ?? fastUtf8ByteLength(content),
    isHugeFile: opts?.isHugeFile ?? false,
    isBinary: opts?.isBinary ?? false,
    bookmarks: [],
    history:
      content.length > LARGE_HISTORY_THRESHOLD
        ? []
        : [
            {
              id: nanoid(6),
              timestamp: Date.now(),
              label: opts?.path ? 'Opened file' : 'Created buffer',
              content,
            },
          ],
    historyIndex: 0,
  };
}

const DEFAULT_SAMPLE_CONTENT = `import { invoke } from "@tauri-apps/api/core";
import type { AppInfo } from "./bindings";

// Flint Editor — Live Buffer
export async function loadAppInfo(): Promise<AppInfo> {
  return await invoke<AppInfo>("get_app_info");
}

export function highlight(line: string, query: string) {
  return line.replace(new RegExp(query, "gi"), "<mark>$&</mark>");
}
`;

export const useEditorStore = create<EditorStoreState>()(
  immer((set, get) => ({
    tabs: [
      {
        ...createInitialTab({
          title: 'search.ts',
          content: DEFAULT_SAMPLE_CONTENT,
        }),
        id: 'initial-search-ts',
      },
    ],
    activeTabId: 'initial-search-ts',
    secondaryTabId: null,
    splitMode: 'none' as SplitMode,
    focusedPane: 'primary' as const,
    diffTarget: null,
    workspaceRoot: 'flint',
    sidebarVisible: true,
    toolbarVisible: true,
    historyPanelOpen: false,
    recentFiles: [
      { path: '~/projects/flint', title: 'flint', folder: '~/projects' },
      { path: '~/documents/notes.md', title: 'notes.md', folder: '~/documents' },
    ],

    newTab: (opts) => {
      let createdId = '';
      set((state) => {
        const count = state.tabs.length + 1;
        const tab = createInitialTab({
          path: opts?.path ?? null,
          title: opts?.title ?? `untitled-${count}.txt`,
          content: opts?.content ?? '',
        });
        createdId = tab.id;
        state.tabs.push(tab);
        state.activeTabId = tab.id;
      });
      return createdId;
    },

    openDocument: (doc) => {
      let openedId = '';
      set((state) => {
        if (doc.path) {
          const existing = state.tabs.find((t) => t.path === doc.path);
          if (existing) {
            openedId = existing.id;
            state.activeTabId = existing.id;
            return;
          }
        }
        const tab = createInitialTab({
          path: doc.path,
          title: doc.title,
          content: doc.content,
          encoding: doc.encoding,
          eol: doc.eol,
          sizeBytes: doc.sizeBytes,
          isHugeFile: doc.isHugeFile,
          isBinary: doc.isBinary ?? false,
        });
        openedId = tab.id;
        state.tabs.push(tab);
        state.activeTabId = tab.id;
        if (doc.path) {
          const parts = doc.path.split(/[\\/]/);
          const folder = parts.slice(0, -1).join('/') || '/';
          state.recentFiles = [
            { path: doc.path, title: doc.title, folder },
            ...state.recentFiles.filter((r) => r.path !== doc.path),
          ].slice(0, 12);
        }
      });
      return openedId;
    },

    replaceTabContentFromRead: (id, doc) =>
      set((state) => {
        const tab = state.tabs.find((t) => t.id === id);
        if (!tab) return;
        tab.content = doc.content;
        tab.savedContent = doc.content;
        tab.encoding = doc.encoding;
        tab.eol = doc.eol;
        tab.sizeBytes = doc.sizeBytes;
        tab.isHugeFile = doc.isHugeFile;
        tab.isBinary = doc.isBinary;
        tab.isDirty = false;
      }),

    setActiveTab: (id) =>
      set((state) => {
        if (state.tabs.some((t) => t.id === id)) {
          if (state.splitMode !== 'none' && state.focusedPane === 'secondary') {
            state.secondaryTabId = id;
          } else {
            state.activeTabId = id;
          }
        }
      }),

    setSecondaryTab: (id) =>
      set((state) => {
        if (id === null || state.tabs.some((t) => t.id === id)) {
          state.secondaryTabId = id;
        }
      }),

    setSplitMode: (mode, tabId) =>
      set((state) => {
        state.splitMode = mode;
        if (mode === 'none') {
          state.focusedPane = 'primary';
          return;
        }
        if (tabId && state.tabs.some((t) => t.id === tabId)) {
          state.secondaryTabId = tabId;
        } else if (!state.secondaryTabId || !state.tabs.some((t) => t.id === state.secondaryTabId)) {
          const other = state.tabs.find((t) => t.id !== state.activeTabId);
          state.secondaryTabId = other ? other.id : state.activeTabId;
        }
      }),

    setFocusedPane: (pane) =>
      set((state) => {
        state.focusedPane = pane;
      }),

    cloneActiveToSplit: (mode = 'horizontal') =>
      set((state) => {
        if (!state.activeTabId) return;
        state.splitMode = mode;
        state.secondaryTabId = state.activeTabId;
      }),

    setDiffTarget: (target) =>
      set((state) => {
        state.diffTarget = target;
      }),

    setWorkspaceRoot: (root) =>
      set((state) => {
        state.workspaceRoot = root;
      }),

    updateContent: (id, content, historyLabel) =>
      set((state) => {
        const tab = state.tabs.find((t) => t.id === id);
        if (!tab || tab.isHugeFile) return;
        if (tab.content === content) return;
        tab.content = content;
        tab.isDirty = content !== tab.savedContent;
        tab.sizeBytes = fastUtf8ByteLength(content);
        if (content.length > LARGE_HISTORY_THRESHOLD) {
          if (tab.history.length > 0) {
            tab.history = [];
            tab.historyIndex = 0;
          }
          return;
        }
        // [OPTIMASI-#4] Coalesce rapid consecutive typing snapshots within 1200ms to bound RAM.
        const label = historyLabel ?? 'Edit';
        const now = Date.now();
        const atTip = tab.historyIndex === tab.history.length - 1;
        const tip = tab.history[tab.historyIndex];
        if (
          atTip &&
          tip &&
          label === 'Edit' &&
          tip.label === 'Edit' &&
          now - tip.timestamp < 1200 &&
          tab.history.length > 1
        ) {
          tip.content = content;
          tip.timestamp = now;
          return;
        }
        const base = tab.history.slice(0, tab.historyIndex + 1);
        base.push({
          id: nanoid(6),
          timestamp: now,
          label,
          content,
        });
        if (base.length > 50) base.shift();
        tab.history = base;
        tab.historyIndex = base.length - 1;
      }),

    markBufferDirtyMeta: (id, isDirty, sizeBytes) =>
      set((state) => {
        const tab = state.tabs.find((t) => t.id === id);
        if (!tab || tab.isHugeFile) return;
        if (tab.isDirty !== isDirty) tab.isDirty = isDirty;
        if (tab.sizeBytes !== sizeBytes) tab.sizeBytes = sizeBytes;
      }),

    markSaved: (id, path, title, content) =>
      set((state) => {
        const tab = state.tabs.find((t) => t.id === id);
        if (!tab) return;
        tab.path = path;
        tab.title = title;
        tab.content = content;
        tab.savedContent = content;
        tab.isDirty = false;
        tab.language = detectLanguageId(title, content);
      }),

    closeTab: (id) =>
      set((state) => {
        const idx = state.tabs.findIndex((t) => t.id === id);
        if (idx === -1) return;
        state.tabs.splice(idx, 1);
        if (state.activeTabId === id) {
          const next = state.tabs[idx] ?? state.tabs[idx - 1] ?? null;
          state.activeTabId = next ? next.id : null;
        }
        if (state.secondaryTabId === id) {
          const fallback = state.tabs.find((t) => t.id !== state.activeTabId) ?? state.tabs[0] ?? null;
          state.secondaryTabId = fallback ? fallback.id : null;
          if (!state.secondaryTabId) {
            state.splitMode = 'none';
            state.focusedPane = 'primary';
          }
        }
      }),

    closeOtherTabs: (id) =>
      set((state) => {
        state.tabs = state.tabs.filter((t) => t.id === id || t.isPinned);
        if (!state.tabs.some((t) => t.id === state.activeTabId)) {
          state.activeTabId = id;
        }
      }),

    closeTabsToRight: (id) =>
      set((state) => {
        const idx = state.tabs.findIndex((t) => t.id === id);
        if (idx === -1) return;
        state.tabs = state.tabs.filter((t, i) => i <= idx || t.isPinned);
        if (!state.tabs.some((t) => t.id === state.activeTabId)) {
          state.activeTabId = id;
        }
      }),

    closeSavedTabs: () =>
      set((state) => {
        state.tabs = state.tabs.filter((t) => t.isDirty || t.isPinned);
        if (!state.tabs.some((t) => t.id === state.activeTabId)) {
          state.activeTabId = state.tabs[0]?.id ?? null;
        }
      }),

    togglePin: (id) =>
      set((state) => {
        const tab = state.tabs.find((t) => t.id === id);
        if (!tab) return;
        tab.isPinned = !tab.isPinned;
        state.tabs.sort((a, b) => Number(b.isPinned) - Number(a.isPinned));
      }),

    reorderTabs: (fromIndex, toIndex) =>
      set((state) => {
        const [moved] = state.tabs.splice(fromIndex, 1);
        if (moved) {
          state.tabs.splice(toIndex, 0, moved);
        }
      }),

    setTabLanguage: (id, language, options) =>
      set((state) => {
        const tab = state.tabs.find((t) => t.id === id);
        if (!tab) return;
        const prevPath = tab.path;
        tab.language = language;
        const nextTitle =
          options?.title ?? replaceFilenameExtensionForLanguage(tab.title, language);
        tab.title = nextTitle;
        if (options?.path !== undefined) {
          tab.path = options.path;
          if (prevPath && options.path) {
            state.recentFiles = state.recentFiles.map((r) =>
              r.path === prevPath ? { ...r, path: options.path!, title: nextTitle } : r,
            );
          }
        }
      }),

    setTabEncoding: (id, encoding) =>
      set((state) => {
        const tab = state.tabs.find((t) => t.id === id);
        if (tab) {
          tab.encoding = encoding;
          tab.isDirty = true;
        }
      }),

    setTabEol: (id, eol) =>
      set((state) => {
        const tab = state.tabs.find((t) => t.id === id);
        if (tab) {
          tab.eol = eol;
          tab.isDirty = true;
        }
      }),

    setTabIndent: (id, indentSize, useSpaces) =>
      set((state) => {
        const tab = state.tabs.find((t) => t.id === id);
        if (tab) {
          tab.indentSize = indentSize;
          tab.useSpaces = useSpaces;
        }
      }),

    toggleTabOption: (id, key) =>
      set((state) => {
        const tab = state.tabs.find((t) => t.id === id);
        if (tab) {
          tab[key] = !tab[key];
        }
      }),

    updateCursor: (id, line, col, selectionCount, selectionChars) =>
      set((state) => {
        const tab = state.tabs.find((t) => t.id === id);
        if (tab) {
          tab.cursorLine = line;
          tab.cursorCol = col;
          tab.selectionCount = selectionCount;
          tab.selectionChars = selectionChars;
        }
      }),

    adjustZoom: (id, deltaPct) =>
      set((state) => {
        const tab = state.tabs.find((t) => t.id === id);
        if (tab) {
          tab.zoomPct = Math.max(60, Math.min(240, tab.zoomPct + deltaPct));
        }
      }),

    toggleBookmark: (id, line) =>
      set((state) => {
        const tab = state.tabs.find((t) => t.id === id);
        if (!tab) return;
        const exists = tab.bookmarks.includes(line);
        tab.bookmarks = exists
          ? tab.bookmarks.filter((b) => b !== line)
          : [...tab.bookmarks, line].sort((a, b) => a - b);
      }),

    restoreHistoryEntry: (id, index) =>
      set((state) => {
        const tab = state.tabs.find((t) => t.id === id);
        if (!tab) return;
        const entry = tab.history[index];
        if (!entry) return;
        tab.historyIndex = index;
        tab.content = entry.content;
        tab.isDirty = entry.content !== tab.savedContent;
      }),

    setSidebarVisible: (visible) =>
      set((state) => {
        state.sidebarVisible = visible;
      }),

    setToolbarVisible: (visible) =>
      set((state) => {
        state.toolbarVisible = visible;
      }),

    setHistoryPanelOpen: (open) =>
      set((state) => {
        state.historyPanelOpen = open;
      }),

    exportSessionSnapshot: () => {
      const state = get();
      return {
        tabs: state.tabs
          .filter((t) => !t.isHugeFile && t.content.length <= SESSION_PERSIST_MAX_CHARS)
          .map((t) => ({
            id: t.id,
            path: t.path,
            title: t.title,
            content: t.content,
            savedContent: t.savedContent,
            isDirty: t.isDirty,
            isPinned: t.isPinned,
            encoding: t.encoding,
            eol: t.eol,
            language: t.language,
            indentSize: t.indentSize,
            useSpaces: t.useSpaces,
            wordWrap: t.wordWrap,
            showWhitespace: t.showWhitespace,
            showMinimap: t.showMinimap,
            spellCheck: t.spellCheck,
            cursorLine: t.cursorLine,
            cursorCol: t.cursorCol,
            zoomPct: t.zoomPct,
            bookmarks: [...t.bookmarks],
          })),
        activeTabId: state.activeTabId,
        secondaryTabId: state.secondaryTabId,
        splitMode: state.splitMode,
        sidebarVisible: state.sidebarVisible,
        toolbarVisible: state.toolbarVisible,
        workspaceRoot: state.workspaceRoot,
        recentFiles: [...state.recentFiles],
      };
    },

    hydrateSessionSnapshot: (snapshot: SessionSnapshot) =>
      set((state) => {
        if (snapshot.tabs.length > 0) {
          state.tabs = snapshot.tabs.map((t) => ({
            id: t.id,
            path: t.path,
            title: t.title,
            content: t.content,
            savedContent: t.savedContent,
            isDirty: t.isDirty,
            isPinned: t.isPinned,
            encoding: t.encoding as FileEncoding,
            eol: t.eol,
            language: t.language,
            indentSize: t.indentSize,
            useSpaces: t.useSpaces,
            wordWrap: t.wordWrap,
            showWhitespace: t.showWhitespace,
            showMinimap: t.showMinimap,
            spellCheck: t.spellCheck,
            cursorLine: t.cursorLine,
            cursorCol: t.cursorCol,
            selectionCount: 1,
            selectionChars: 0,
            zoomPct: t.zoomPct,
            sizeBytes: fastUtf8ByteLength(t.content),
            isHugeFile: false,
            isBinary: false,
            bookmarks: [...t.bookmarks],
            history: [
              {
                id: nanoid(6),
                timestamp: Date.now(),
                label: 'Session Restored',
                content: t.content,
              },
            ],
            historyIndex: 0,
          }));
          state.activeTabId =
            snapshot.activeTabId && state.tabs.some((tab) => tab.id === snapshot.activeTabId)
              ? snapshot.activeTabId
              : state.tabs[0]?.id ?? null;
          state.secondaryTabId =
            snapshot.secondaryTabId && state.tabs.some((tab) => tab.id === snapshot.secondaryTabId)
              ? snapshot.secondaryTabId
              : null;
          state.splitMode = snapshot.splitMode;
        }
        state.sidebarVisible = snapshot.sidebarVisible;
        state.toolbarVisible = snapshot.toolbarVisible;
        if (snapshot.workspaceRoot !== undefined) {
          state.workspaceRoot = snapshot.workspaceRoot;
        }
        if (snapshot.recentFiles) {
          state.recentFiles = snapshot.recentFiles;
        }
      }),

    reset: () =>
      set((state) => {
        state.tabs = [];
        state.activeTabId = null;
        state.secondaryTabId = null;
        state.splitMode = 'none';
        state.focusedPane = 'primary';
        state.diffTarget = null;
      }),
  })),
);

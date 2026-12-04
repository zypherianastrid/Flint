import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { SearchHit, SearchProgress, SearchSummary } from '../core/ipc';

export type SearchScopeMode = 'current_file' | 'open_tabs' | 'folder';

export interface SearchFileGroup {
  filePath: string;
  displayName: string;
  hits: SearchHit[];
  collapsed: boolean;
}

export interface SearchStoreState {
  findOpen: boolean;
  replaceExpanded: boolean;
  resultsPanelOpen: boolean;
  bottomTab: 'results' | 'find_in_files' | 'output';
  query: string;
  replacement: string;
  regex: boolean;
  matchCase: boolean;
  wholeWord: boolean;
  multiline: boolean;
  extendedEscapes: boolean;
  preserveCase: boolean;
  markAll: boolean;
  scope: SearchScopeMode;
  folderPath: string;
  includeGlobs: string;
  excludeGlobs: string;
  activeMatchIndex: number;
  history: string[];
  activeSearchId: string | null;
  isSearching: boolean;
  progress: SearchProgress | null;
  summary: SearchSummary | null;
  groups: SearchFileGroup[];

  setFindOpen: (open: boolean, withReplace?: boolean) => void;
  setResultsPanelOpen: (open: boolean, tab?: 'results' | 'find_in_files' | 'output') => void;
  setQuery: (query: string) => void;
  setReplacement: (replacement: string) => void;
  toggleFlag: (
    key: 'regex' | 'matchCase' | 'wholeWord' | 'multiline' | 'extendedEscapes' | 'preserveCase' | 'markAll',
  ) => void;
  setScope: (scope: SearchScopeMode) => void;
  setFolderPath: (path: string) => void;
  setIncludeGlobs: (globs: string) => void;
  setExcludeGlobs: (globs: string) => void;
  setActiveMatchIndex: (idx: number) => void;
  pushHistory: (query: string) => void;
  startStream: (searchId: string, query: string) => void;
  appendHits: (hits: SearchHit[]) => void;
  updateProgress: (progress: SearchProgress) => void;
  finishStream: (summary: SearchSummary) => void;
  toggleGroupCollapse: (filePath: string) => void;
  clearResults: () => void;
  reset: () => void;
}

export const useSearchStore = create<SearchStoreState>()(
  immer((set) => ({
    findOpen: false,
    replaceExpanded: false,
    resultsPanelOpen: false,
    bottomTab: 'results',
    query: '',
    replacement: '',
    regex: false,
    matchCase: false,
    wholeWord: false,
    multiline: false,
    extendedEscapes: false,
    preserveCase: false,
    markAll: true,
    scope: 'open_tabs',
    folderPath: '',
    includeGlobs: '',
    excludeGlobs: '',
    activeMatchIndex: 0,
    history: [],
    activeSearchId: null,
    isSearching: false,
    progress: null,
    summary: null,
    groups: [],

    setFindOpen: (open, withReplace) =>
      set((state) => {
        state.findOpen = open;
        if (withReplace !== undefined) state.replaceExpanded = withReplace;
      }),

    setResultsPanelOpen: (open, tab) =>
      set((state) => {
        state.resultsPanelOpen = open;
        if (tab) state.bottomTab = tab;
      }),

    setQuery: (query) =>
      set((state) => {
        state.query = query;
        state.activeMatchIndex = 0;
      }),

    setReplacement: (replacement) =>
      set((state) => {
        state.replacement = replacement;
      }),

    toggleFlag: (key) =>
      set((state) => {
        state[key] = !state[key];
      }),

    setScope: (scope) =>
      set((state) => {
        state.scope = scope;
      }),

    setFolderPath: (path) =>
      set((state) => {
        state.folderPath = path;
      }),

    setIncludeGlobs: (globs) =>
      set((state) => {
        state.includeGlobs = globs;
      }),

    setExcludeGlobs: (globs) =>
      set((state) => {
        state.excludeGlobs = globs;
      }),

    setActiveMatchIndex: (idx) =>
      set((state) => {
        state.activeMatchIndex = idx;
      }),

    pushHistory: (query) =>
      set((state) => {
        const trimmed = query.trim();
        if (!trimmed) return;
        state.history = [trimmed, ...state.history.filter((q) => q !== trimmed)].slice(0, 20);
      }),

    startStream: (searchId, query) =>
      set((state) => {
        state.activeSearchId = searchId;
        state.isSearching = true;
        state.progress = { search_id: searchId, files_scanned: 0, total_matches: 0 };
        state.summary = null;
        state.groups = [];
        state.resultsPanelOpen = true;
        state.bottomTab = 'results';
        const trimmed = query.trim();
        if (trimmed) {
          state.history = [trimmed, ...state.history.filter((q) => q !== trimmed)].slice(0, 20);
        }
      }),

    appendHits: (hits) =>
      set((state) => {
        for (const hit of hits) {
          if (state.activeSearchId && hit.search_id !== state.activeSearchId) continue;
          let group = state.groups.find((g) => g.filePath === hit.file_path);
          if (!group) {
            group = {
              filePath: hit.file_path,
              displayName: hit.display_name,
              hits: [],
              collapsed: false,
            };
            state.groups.push(group);
          }
          group.hits.push(hit);
        }
      }),

    updateProgress: (progress) =>
      set((state) => {
        if (state.activeSearchId === progress.search_id) {
          state.progress = progress;
        }
      }),

    finishStream: (summary) =>
      set((state) => {
        if (!state.activeSearchId || state.activeSearchId === summary.search_id) {
          state.isSearching = false;
          state.summary = summary;
        }
      }),

    toggleGroupCollapse: (filePath) =>
      set((state) => {
        const g = state.groups.find((item) => item.filePath === filePath);
        if (g) g.collapsed = !g.collapsed;
      }),

    clearResults: () =>
      set((state) => {
        state.groups = [];
        state.summary = null;
        state.progress = null;
      }),

    reset: () =>
      set((state) => {
        state.findOpen = false;
        state.replaceExpanded = false;
        state.resultsPanelOpen = false;
        state.query = '';
        state.replacement = '';
        state.history = [];
        state.groups = [];
        state.summary = null;
        state.progress = null;
        state.isSearching = false;
        state.activeSearchId = null;
      }),
  })),
);

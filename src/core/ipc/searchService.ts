import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { nanoid } from 'nanoid';
import {
  commands,
  type OpenTabInput,
  type ReplaceInFilesResult,
  type SearchHit,
  type SearchOptions,
  type SearchProgress,
  type SearchSummary,
} from './bindings';
import { isTauriRuntime } from './fileService';
import { computeBufferMatches, replaceAllInBuffer } from '../../features/search/bufferSearch';
import type { DocumentTab } from '../../stores/editorStore';

function parseGlobs(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export interface StreamSearchCallbacks {
  onStart?: (searchId: string) => void;
  onHits: (hits: SearchHit[]) => void;
  onProgress: (progress: SearchProgress) => void;
  onDone: (summary: SearchSummary) => void;
}

/** Runs Rust ripgrep streaming search in Tauri or falls back to in-memory buffer search in web preview. */
export async function startStreamingSearch(params: {
  query: string;
  regex: boolean;
  matchCase: boolean;
  wholeWord: boolean;
  multiline: boolean;
  extendedEscapes: boolean;
  scope: 'current_file' | 'open_tabs' | 'folder';
  activeTab: DocumentTab | null;
  tabs: readonly DocumentTab[];
  folderPath: string;
  includeGlobs: string;
  excludeGlobs: string;
  callbacks: StreamSearchCallbacks;
}): Promise<{ searchId: string; cancel: () => Promise<void>; completion: Promise<SearchSummary> }> {
  const searchId = nanoid(8);
  params.callbacks.onStart?.(searchId);

  if (isTauriRuntime()) {
    const scopeObj: SearchOptions['scope'] =
      params.scope === 'folder'
        ? {
            kind: 'folder',
            root: params.folderPath || '.',
            include_globs: parseGlobs(params.includeGlobs),
            exclude_globs: parseGlobs(params.excludeGlobs),
          }
        : params.scope === 'current_file' && params.activeTab
          ? {
              kind: 'current_file',
              path: params.activeTab.path ?? params.activeTab.title,
              content: params.activeTab.content,
            }
          : {
              kind: 'open_tabs',
              tabs: params.tabs.map<OpenTabInput>((t) => ({
                id: t.id,
                path: t.path,
                title: t.title,
                content: t.content,
              })),
            };

    let buffer: SearchHit[] = [];
    let flushTimer: number | null = null;
    const flush = () => {
      if (buffer.length > 0) {
        const batch = buffer;
        buffer = [];
        params.callbacks.onHits(batch);
      }
      flushTimer = null;
    };

    const unlisteners: UnlistenFn[] = [];
    unlisteners.push(
      await listen<SearchHit>('search:hit', (ev) => {
        if (ev.payload.search_id !== searchId) return;
        buffer.push(ev.payload);
        if (buffer.length >= 40) {
          if (flushTimer !== null) window.clearTimeout(flushTimer);
          flush();
        } else if (flushTimer === null) {
          flushTimer = window.setTimeout(flush, 16);
        }
      }),
    );
    unlisteners.push(
      await listen<SearchProgress>('search:progress', (ev) => {
        if (ev.payload.search_id === searchId) {
          params.callbacks.onProgress(ev.payload);
        }
      }),
    );

    const completion = commands
      .searchStart(searchId, {
        query: params.query,
        regex: params.regex,
        match_case: params.matchCase,
        whole_word: params.wholeWord,
        multiline: params.multiline,
        extended_escapes: params.extendedEscapes,
        scope: scopeObj,
      })
      .then((res) => {
        if (flushTimer !== null) window.clearTimeout(flushTimer);
        flush();
        for (const unlisten of unlisteners) unlisten();
        if (res.status === 'error') {
          throw new Error(res.error.message);
        }
        params.callbacks.onDone(res.data);
        return res.data;
      });

    return {
      searchId,
      cancel: async () => {
        await commands.searchCancel(searchId);
      },
      completion,
    };
  }

  // Web preview / test fallback searching open tabs
  let cancelled = false;
  const started = performance.now();
  const targetTabs =
    params.scope === 'current_file' && params.activeTab ? [params.activeTab] : params.tabs;

  const hits: SearchHit[] = [];
  let filesMatched = 0;

  for (const tab of targetTabs) {
    if (cancelled) break;
    const lines = tab.content.split('\n');
    const res = computeBufferMatches(tab.content, {
      query: params.query,
      regex: params.regex,
      matchCase: params.matchCase,
      wholeWord: params.wholeWord,
      multiline: params.multiline,
      extendedEscapes: params.extendedEscapes,
    });
    if (res.error) {
      throw new Error(res.error);
    }
    if (res.matches.length > 0) {
      filesMatched += 1;
      for (const m of res.matches) {
        hits.push({
          search_id: searchId,
          file_path: tab.path ?? tab.id,
          display_name: tab.title,
          line: m.line,
          column: m.column,
          match_len: m.text.length,
          line_text: lines[m.line - 1] ?? '',
          match_text: m.text,
        });
      }
    }
  }

  const summary: SearchSummary = {
    search_id: searchId,
    total_matches: hits.length,
    files_matched: filesMatched,
    files_scanned: targetTabs.length,
    elapsed_ms: Math.max(1, Math.round(performance.now() - started)),
    cancelled,
  };

  const completion = Promise.resolve().then(() => {
    if (hits.length > 0) params.callbacks.onHits(hits);
    params.callbacks.onDone(summary);
    return summary;
  });

  return {
    searchId,
    cancel: async () => {
      cancelled = true;
    },
    completion,
  };
}

export async function runReplaceInFiles(params: {
  query: string;
  replacement: string;
  regex: boolean;
  matchCase: boolean;
  wholeWord: boolean;
  multiline: boolean;
  extendedEscapes: boolean;
  preserveCase: boolean;
  scope: 'current_file' | 'open_tabs' | 'folder';
  activeTab: DocumentTab | null;
  tabs: readonly DocumentTab[];
  folderPath: string;
  includeGlobs: string;
  excludeGlobs: string;
  updateOpenTabContent: (id: string, nextContent: string) => void;
}): Promise<ReplaceInFilesResult> {
  if (isTauriRuntime() && params.scope === 'folder') {
    const res = await commands.replaceInFiles(
      {
        query: params.query,
        regex: params.regex,
        match_case: params.matchCase,
        whole_word: params.wholeWord,
        multiline: params.multiline,
        extended_escapes: params.extendedEscapes,
        scope: {
          kind: 'folder',
          root: params.folderPath || '.',
          include_globs: parseGlobs(params.includeGlobs),
          exclude_globs: parseGlobs(params.excludeGlobs),
        },
      },
      params.replacement,
      params.preserveCase,
    );
    if (res.status === 'error') throw new Error(res.error.message);
    return res.data;
  }

  const started = performance.now();
  const targetTabs =
    params.scope === 'current_file' && params.activeTab ? [params.activeTab] : params.tabs;
  let filesModified = 0;
  let replacementsMade = 0;
  for (const tab of targetTabs) {
    if (tab.isHugeFile) continue;
    const out = replaceAllInBuffer(
      tab.content,
      params.replacement,
      {
        query: params.query,
        regex: params.regex,
        matchCase: params.matchCase,
        wholeWord: params.wholeWord,
        multiline: params.multiline,
        extendedEscapes: params.extendedEscapes,
      },
      params.preserveCase,
    );
    if (out.error) throw new Error(out.error);
    if (out.count > 0) {
      filesModified += 1;
      replacementsMade += out.count;
      params.updateOpenTabContent(tab.id, out.nextText);
    }
  }
  return {
    files_modified: filesModified,
    replacements_made: replacementsMade,
    elapsed_ms: Math.max(1, Math.round(performance.now() - started)),
  };
}

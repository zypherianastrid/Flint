import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import {
  commands,
  type LspCompletionItem,
  type LspDiagnostic,
  type LspHoverResult,
  type LspLocation,
  type LspServerStatus,
  type LspTextEdit,
} from '../core/ipc/bindings';
import { isTauriRuntime } from '../core/ipc/fileService';

export const DEFAULT_LSP_CATALOG: readonly LspServerStatus[] = [
  { language_id: 'rust', server_name: 'rust-analyzer', command: 'rust-analyzer', available: false, running: false, source: 'missing' },
  { language_id: 'typescript', server_name: 'TypeScript Language Server', command: 'typescript-language-server', available: false, running: false, source: 'missing' },
  { language_id: 'javascript', server_name: 'TypeScript Language Server (JS)', command: 'typescript-language-server', available: false, running: false, source: 'missing' },
  { language_id: 'python', server_name: 'Pyright / Pylsp', command: 'pyright-langserver', available: false, running: false, source: 'missing' },
  { language_id: 'go', server_name: 'gopls', command: 'gopls', available: false, running: false, source: 'missing' },
  { language_id: 'cpp', server_name: 'clangd', command: 'clangd', available: false, running: false, source: 'missing' },
];

export function normalizeDiagnosticKey(pathOrId: string): string {
  return pathOrId.replace(/^file:\/\/\/?/i, '').replace(/\\/g, '/').toLowerCase();
}

/** Fast zero-latency structural diagnostics for JSON syntax & unbalanced brackets in any buffer. */
export function computeLocalDiagnostics(languageId: string, text: string): LspDiagnostic[] {
  if (!text || text.length > 500_000) return [];
  const lang = languageId.toLowerCase();

  if (lang === 'json') {
    try {
      JSON.parse(text);
      return [];
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON syntax';
      const posMatch = /position\s+(\d+)/i.exec(msg);
      const offset = posMatch ? Math.min(text.length, Number(posMatch[1])) : 0;
      const prefix = text.slice(0, offset);
      const lines = prefix.split('\n');
      const line = Math.max(0, lines.length - 1);
      const col = Math.max(0, (lines[lines.length - 1] ?? '').length);
      return [
        {
          start_line: line,
          start_col: col,
          end_line: line,
          end_col: col + 1,
          severity: 'error',
          message: msg,
          source: 'flint-json',
        },
      ];
    }
  }

  // Bracket balance sanity check for code languages
  if (!['typescript', 'tsx', 'javascript', 'jsx', 'rust', 'go', 'cpp', 'c', 'css', 'scss'].includes(lang)) {
    return [];
  }

  const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
  const closeToOpen: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  const stack: Array<{ ch: string; line: number; col: number }> = [];
  let inString: string | null = null;
  let inLineComment = false;
  let inBlockComment = false;
  let line = 0;
  let col = 0;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    const next = text[i + 1] ?? '';

    if (ch === '\n') {
      line += 1;
      col = 0;
      inLineComment = false;
      if (inString !== '`') inString = null;
      continue;
    }

    if (inLineComment) {
      col += 1;
      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
        col += 2;
      } else {
        col += 1;
      }
      continue;
    }

    if (inString) {
      if (ch === '\\') {
        i += 1;
        col += 2;
        continue;
      }
      if (ch === inString) {
        inString = null;
      }
      col += 1;
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 1;
      col += 2;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 1;
      col += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inString = ch;
      col += 1;
      continue;
    }

    if (pairs[ch]) {
      stack.push({ ch, line, col });
    } else if (closeToOpen[ch]) {
      const top = stack[stack.length - 1];
      if (!top || top.ch !== closeToOpen[ch]) {
        return [
          {
            start_line: line,
            start_col: col,
            end_line: line,
            end_col: col + 1,
            severity: 'error',
            message: `Unmatched closing '${ch}'`,
            source: 'flint-syntax',
          },
        ];
      }
      stack.pop();
    }
    col += 1;
  }

  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1]!;
    return [
      {
        start_line: unclosed.line,
        start_col: unclosed.col,
        end_line: unclosed.line,
        end_col: unclosed.col + 1,
        severity: 'error',
        message: `Unclosed '${unclosed.ch}'`,
        source: 'flint-syntax',
      },
    ];
  }

  return [];
}

interface LspStoreState {
  servers: LspServerStatus[];
  diagnosticsByKey: Record<string, LspDiagnostic[]>;
  localDiagnosticsByTab: Record<string, LspDiagnostic[]>;
  docVersions: Record<string, number>;
  logs: string[];

  detectServers: () => Promise<void>;
  startServer: (languageId: string, workspaceRoot: string | null, commandOverride?: string | null) => Promise<LspServerStatus | null>;
  stopServer: (languageId: string) => Promise<void>;
  setServerDiagnostics: (uri: string, diagnostics: LspDiagnostic[]) => void;
  updateLocalDiagnostics: (tabId: string, languageId: string, text: string) => void;
  syncDocument: (languageId: string, filePath: string | null, tabId: string, text: string, kind: 'open' | 'change' | 'close') => Promise<void>;
  requestCompletions: (languageId: string, filePath: string | null, line: number, character: number) => Promise<LspCompletionItem[]>;
  requestHover: (languageId: string, filePath: string | null, line: number, character: number) => Promise<LspHoverResult | null>;
  requestDefinition: (languageId: string, filePath: string | null, line: number, character: number) => Promise<LspLocation[]>;
  requestFormat: (languageId: string, filePath: string | null, tabSize: number, insertSpaces: boolean) => Promise<LspTextEdit[]>;
  pushLog: (line: string) => void;
  getDiagnosticsForTab: (tabId: string, filePath: string | null) => LspDiagnostic[];
}

export const useLspStore = create<LspStoreState>()(
  immer((set, get) => ({
    servers: [...DEFAULT_LSP_CATALOG],
    diagnosticsByKey: {},
    localDiagnosticsByTab: {},
    docVersions: {},
    logs: [],

    detectServers: async () => {
      if (!isTauriRuntime()) return;
      const res = await commands.lspDetectServers();
      if (res.status === 'ok') {
        set((s) => {
          s.servers = res.data;
        });
      }
    },

    startServer: async (languageId, workspaceRoot, commandOverride = null) => {
      if (!isTauriRuntime()) return null;
      const res = await commands.lspStart(languageId, workspaceRoot, commandOverride);
      if (res.status === 'error') {
        set((s) => {
          s.logs.push(`[lsp:${languageId}] start error: ${res.error.message}`);
        });
        return null;
      }
      set((s) => {
        s.logs.push(`[lsp:${res.data.language_id}] started ${res.data.server_name} (${res.data.source})`);
      });
      await get().detectServers();
      return res.data;
    },

    stopServer: async (languageId) => {
      if (!isTauriRuntime()) return;
      await commands.lspStop(languageId);
      await get().detectServers();
    },

    setServerDiagnostics: (uri, diagnostics) => {
      const key = normalizeDiagnosticKey(uri);
      set((s) => {
        s.diagnosticsByKey[key] = diagnostics;
      });
    },

    updateLocalDiagnostics: (tabId, languageId, text) => {
      const diags = computeLocalDiagnostics(languageId, text);
      set((s) => {
        s.localDiagnosticsByTab[tabId] = diags;
      });
    },

    syncDocument: async (languageId, filePath, tabId, text, kind) => {
      get().updateLocalDiagnostics(tabId, languageId, text);
      if (!isTauriRuntime() || !filePath) return;
      const prevVer = get().docVersions[tabId] ?? 0;
      const nextVer = kind === 'open' ? 1 : prevVer + 1;
      set((s) => {
        s.docVersions[tabId] = nextVer;
      });
      await commands.lspNotifyDocument(languageId, filePath, nextVer, text, kind);
    },

    requestCompletions: async (languageId, filePath, line, character) => {
      if (!isTauriRuntime() || !filePath) return [];
      const res = await commands.lspRequestCompletion(languageId, filePath, line, character);
      return res.status === 'ok' ? res.data : [];
    },

    requestHover: async (languageId, filePath, line, character) => {
      if (!isTauriRuntime() || !filePath) return null;
      const res = await commands.lspRequestHover(languageId, filePath, line, character);
      return res.status === 'ok' ? res.data : null;
    },

    requestDefinition: async (languageId, filePath, line, character) => {
      if (!isTauriRuntime() || !filePath) return [];
      const res = await commands.lspRequestDefinition(languageId, filePath, line, character);
      return res.status === 'ok' ? res.data : [];
    },

    requestFormat: async (languageId, filePath, tabSize, insertSpaces) => {
      if (!isTauriRuntime() || !filePath) return [];
      const res = await commands.lspRequestFormat(languageId, filePath, tabSize, insertSpaces);
      return res.status === 'ok' ? res.data : [];
    },

    pushLog: (line) =>
      set((s) => {
        s.logs = [...s.logs.slice(-49), line];
      }),

    getDiagnosticsForTab: (tabId, filePath) => {
      const serverDiags = filePath ? get().diagnosticsByKey[normalizeDiagnosticKey(filePath)] ?? [] : [];
      const localDiags = get().localDiagnosticsByTab[tabId] ?? [];
      return serverDiags.length > 0 ? serverDiags : localDiags;
    },
  })),
);

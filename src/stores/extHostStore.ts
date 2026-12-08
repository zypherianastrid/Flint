import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import {
  commands,
  type ExtHostStatus,
  type InstalledExtensionRecord,
  type LspCompletionItem,
  type LspTextEdit,
} from '../core/ipc/bindings';
import { isTauriRuntime } from '../core/ipc/fileService';

export interface ExtWebviewPanelState {
  id: string;
  viewType: string;
  title: string;
  html: string;
}

export interface ExtStatusItem {
  id: string;
  text: string;
  tooltip?: string;
  command?: string;
}

interface ExtHostStoreState {
  status: ExtHostStatus;
  logs: string[];
  activeWebview: ExtWebviewPanelState | null;
  statusBarItems: Record<string, ExtStatusItem>;
  docVersions: Record<string, number>;

  refreshStatus: () => Promise<void>;
  ensureStarted: (workspaceRoot: string | null) => Promise<boolean>;
  activateExtensions: (
    extensions: readonly InstalledExtensionRecord[],
    workspaceRoot: string | null,
  ) => Promise<void>;
  executeCommand: (commandId: string) => Promise<string | null>;
  syncDocument: (filePath: string | null, languageId: string, tabId: string, text: string) => Promise<void>;
  requestCompletions: (filePath: string | null, line: number, character: number) => Promise<LspCompletionItem[]>;
  requestFormat: (filePath: string | null, tabSize: number, insertSpaces: boolean) => Promise<LspTextEdit[]>;
  stopHost: () => Promise<void>;
  pushLog: (line: string) => void;
  setActiveWebview: (panel: ExtWebviewPanelState | null) => void;
  updateStatusBarItem: (item: {
    id: string;
    text: string | null;
    tooltip: string | null;
    command: string | null;
    visible: boolean;
  }) => void;
}

const DEFAULT_EXT_HOST_STATUS: ExtHostStatus = {
  available: false,
  running: false,
  runtime_name: 'Node.js',
  runtime_path: null,
  activated_ids: [],
  registered_commands: [],
};

export const useExtHostStore = create<ExtHostStoreState>()(
  immer((set, get) => ({
    status: DEFAULT_EXT_HOST_STATUS,
    logs: [],
    activeWebview: null,
    statusBarItems: {},
    docVersions: {},

    refreshStatus: async () => {
      if (!isTauriRuntime()) return;
      const res = await commands.extHostStatus();
      if (res.status === 'ok') {
        set((s) => {
          s.status = res.data;
        });
      }
    },

    ensureStarted: async (workspaceRoot) => {
      if (!isTauriRuntime()) return false;
      if (get().status.running) return true;
      const res = await commands.extHostStart(workspaceRoot);
      if (res.status === 'ok') {
        set((s) => {
          s.status = res.data;
        });
        return true;
      }
      set((s) => {
        s.logs = [...s.logs.slice(-49), `[ext-host] ${res.error.message}`];
      });
      return false;
    },

    activateExtensions: async (extensions, workspaceRoot) => {
      if (!isTauriRuntime()) return;
      const candidates = extensions.filter((e) => e.enabled && Boolean(e.main_entry));
      if (candidates.length === 0) return;

      const started = await get().ensureStarted(workspaceRoot);
      if (!started) return;

      const already = new Set(get().status.activated_ids);
      for (const ext of candidates) {
        if (!ext.main_entry || already.has(ext.id)) continue;
        const res = await commands.extHostActivateExtension(ext.id, ext.install_dir, ext.main_entry);
        if (res.status === 'error') {
          set((s) => {
            s.logs = [...s.logs.slice(-49), `[ext-host:${ext.id}] activation error: ${res.error.message}`];
          });
        }
      }
      await get().refreshStatus();
    },

    executeCommand: async (commandId) => {
      if (!isTauriRuntime()) return null;
      const res = await commands.extHostExecuteCommand(commandId);
      if (res.status === 'error') {
        set((s) => {
          s.logs = [...s.logs.slice(-49), `[ext-host:${commandId}] ${res.error.message}`];
        });
        return null;
      }
      return res.data;
    },

    syncDocument: async (filePath, languageId, tabId, text) => {
      if (!isTauriRuntime() || !filePath || !get().status.running) return;
      const prev = get().docVersions[tabId] ?? 0;
      const nextVer = prev + 1;
      set((s) => {
        s.docVersions[tabId] = nextVer;
      });
      await commands.extHostSyncDocument(filePath, languageId, text, nextVer);
    },

    requestCompletions: async (filePath, line, character) => {
      if (!isTauriRuntime() || !filePath || !get().status.running) return [];
      const res = await commands.extHostRequestCompletions(filePath, line, character);
      return res.status === 'ok' ? res.data : [];
    },

    requestFormat: async (filePath, tabSize, insertSpaces) => {
      if (!isTauriRuntime() || !filePath || !get().status.running) return [];
      const res = await commands.extHostRequestFormat(filePath, tabSize, insertSpaces);
      return res.status === 'ok' ? res.data : [];
    },

    stopHost: async () => {
      if (!isTauriRuntime()) return;
      await commands.extHostStop();
      set((s) => {
        s.statusBarItems = {};
      });
      await get().refreshStatus();
    },

    pushLog: (line) =>
      set((s) => {
        s.logs = [...s.logs.slice(-49), line];
      }),

    setActiveWebview: (panel) =>
      set((s) => {
        s.activeWebview = panel;
      }),

    updateStatusBarItem: (item) =>
      set((s) => {
        if (!item.visible || !item.text) {
          delete s.statusBarItems[item.id];
        } else {
          s.statusBarItems[item.id] = {
            id: item.id,
            text: item.text,
            tooltip: item.tooltip ?? undefined,
            command: item.command ?? undefined,
          };
        }
      }),
  })),
);

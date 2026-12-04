import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import {
  DEFAULT_SETTINGS,
  parseKeybindingsJson,
  parseSettingsJson,
  type AppSettings,
  type KeybindingOverride,
  type ParseResult,
} from '../core/config';
import { changeAppLanguage } from '../core/i18n';
import { readConfigJson, resolveConfigPaths, writeConfigJson } from '../core/ipc/configService';

export type SettingsSectionId =
  | 'appearance'
  | 'editor'
  | 'keybindings'
  | 'files'
  | 'search'
  | 'terminal'
  | 'plugins'
  | 'about';

export interface SettingsStoreState {
  settings: AppSettings;
  keybindingOverrides: KeybindingOverride[];
  settingsPath: string;
  keybindingsPath: string;
  settingsOpen: boolean;
  activeSection: SettingsSectionId;
  hydrated: boolean;

  openSettings: (section?: SettingsSectionId) => void;
  closeSettings: () => void;
  setActiveSection: (section: SettingsSectionId) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  applySettingsJson: (rawJson: string) => ParseResult<AppSettings>;
  setKeybindingOverride: (commandId: string, shortcut: string | null) => void;
  applyKeybindingsJson: (rawJson: string) => ParseResult<KeybindingOverride[]>;
  resetKeybinding: (commandId: string) => void;
  resetAllKeybindings: () => void;
  resetSettings: () => void;
  hydrateFromDisk: () => Promise<void>;
  getSettingsJson: () => string;
  getKeybindingsJson: () => string;
}

function persistSettings(settings: AppSettings) {
  const json = `${JSON.stringify(settings, null, 2)}\n`;
  void writeConfigJson('settings', json);
}

function persistKeybindings(overrides: readonly KeybindingOverride[]) {
  const json = `${JSON.stringify(overrides, null, 2)}\n`;
  void writeConfigJson('keybindings', json);
}

export const useSettingsStore = create<SettingsStoreState>()(
  immer((set, get) => ({
    settings: { ...DEFAULT_SETTINGS },
    keybindingOverrides: [],
    settingsPath: 'settings.json',
    keybindingsPath: 'keybindings.json',
    settingsOpen: false,
    activeSection: 'appearance',
    hydrated: false,

    openSettings: (section) =>
      set((state) => {
        state.settingsOpen = true;
        if (section) state.activeSection = section;
      }),

    closeSettings: () =>
      set((state) => {
        state.settingsOpen = false;
      }),

    setActiveSection: (section) =>
      set((state) => {
        state.activeSection = section;
      }),

    updateSettings: (patch) => {
      set((state) => {
        state.settings = { ...state.settings, ...patch };
      });
      const next = get().settings;
      if (patch.language) {
        void changeAppLanguage(patch.language);
      }
      persistSettings(next);
    },

    applySettingsJson: (rawJson) => {
      const parsed = parseSettingsJson(rawJson);
      if (!parsed.ok) return parsed;
      set((state) => {
        state.settings = parsed.data;
      });
      void changeAppLanguage(parsed.data.language);
      persistSettings(parsed.data);
      return parsed;
    },

    setKeybindingOverride: (commandId, shortcut) => {
      set((state) => {
        const idx = state.keybindingOverrides.findIndex((o) => o.commandId === commandId);
        if (idx >= 0) {
          state.keybindingOverrides[idx] = { commandId, shortcut };
        } else {
          state.keybindingOverrides.push({ commandId, shortcut });
        }
      });
      persistKeybindings(get().keybindingOverrides);
    },

    applyKeybindingsJson: (rawJson) => {
      const parsed = parseKeybindingsJson(rawJson);
      if (!parsed.ok) return parsed;
      set((state) => {
        state.keybindingOverrides = parsed.data;
      });
      persistKeybindings(parsed.data);
      return parsed;
    },

    resetKeybinding: (commandId) => {
      set((state) => {
        state.keybindingOverrides = state.keybindingOverrides.filter((o) => o.commandId !== commandId);
      });
      persistKeybindings(get().keybindingOverrides);
    },

    resetAllKeybindings: () => {
      set((state) => {
        state.keybindingOverrides = [];
      });
      persistKeybindings([]);
    },

    resetSettings: () => {
      set((state) => {
        state.settings = { ...DEFAULT_SETTINGS };
      });
      void changeAppLanguage(DEFAULT_SETTINGS.language);
      persistSettings(DEFAULT_SETTINGS);
    },

    hydrateFromDisk: async () => {
      const [paths, sFile, kFile] = await Promise.all([
        resolveConfigPaths(),
        readConfigJson('settings'),
        readConfigJson('keybindings'),
      ]);

      set((state) => {
        state.settingsPath = paths.settingsPath;
        state.keybindingsPath = paths.keybindingsPath;
        if (sFile.exists && sFile.content.trim()) {
          const parsed = parseSettingsJson(sFile.content);
          if (parsed.ok) state.settings = parsed.data;
        }
        if (kFile.exists && kFile.content.trim()) {
          const parsedKb = parseKeybindingsJson(kFile.content);
          if (parsedKb.ok) state.keybindingOverrides = parsedKb.data;
        }
        state.hydrated = true;
      });

      await changeAppLanguage(get().settings.language);
    },

    getSettingsJson: () => `${JSON.stringify(get().settings, null, 2)}\n`,
    getKeybindingsJson: () => `${JSON.stringify(get().keybindingOverrides, null, 2)}\n`,
  })),
);

import { commands, type ConfigFileKind } from './bindings';
import { isTauriRuntime } from './fileService';

const STORAGE_KEY_PREFIX = 'notepadpeak:config:';
const memoryFallback = new Map<string, string>();

function storageKey(kind: ConfigFileKind): string {
  return `${STORAGE_KEY_PREFIX}${kind}`;
}

function readLocalFallback(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function') {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Fall back to in-memory map in restricted environments
  }
  return memoryFallback.get(key) ?? null;
}

function writeLocalFallback(key: string, value: string): void {
  memoryFallback.set(key, value);
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota / disabled localStorage in tests
  }
}

export async function resolveConfigPaths(): Promise<{ settingsPath: string; keybindingsPath: string }> {
  if (isTauriRuntime()) {
    const res = await commands.getConfigPaths();
    if (res.status === 'ok') {
      return {
        settingsPath: res.data.settings_path,
        keybindingsPath: res.data.keybindings_path,
      };
    }
  }
  return {
    settingsPath: 'settings.json',
    keybindingsPath: 'keybindings.json',
  };
}

export async function readConfigJson(kind: ConfigFileKind): Promise<{ path: string; exists: boolean; content: string }> {
  if (isTauriRuntime()) {
    const res = await commands.readConfigFile(kind);
    if (res.status === 'ok') {
      return res.data;
    }
  }
  const path = kind === 'settings' ? 'settings.json' : 'keybindings.json';
  const stored = readLocalFallback(storageKey(kind));
  if (stored === null) {
    return { path, exists: false, content: '' };
  }
  return { path, exists: true, content: stored };
}

export async function writeConfigJson(kind: ConfigFileKind, content: string): Promise<string> {
  if (isTauriRuntime()) {
    const res = await commands.writeConfigFile(kind, content);
    if (res.status === 'ok') {
      return res.data;
    }
    throw new Error(res.error.message);
  }
  writeLocalFallback(storageKey(kind), content);
  return kind === 'settings' ? 'settings.json' : 'keybindings.json';
}

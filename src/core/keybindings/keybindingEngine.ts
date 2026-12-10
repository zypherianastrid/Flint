import { tinykeys, type KeybindingsMap } from 'tinykeys';
import type { CommandDefinition } from '../commands';
import type { KeybindingOverride } from '../config';

const RECENT_COMMANDS_KEY = 'flint:recent_commands';
let memoryRecentCommands: string[] = [];

const KEY_CODE_MAP: Record<string, string> = {
  ',': 'Comma',
  '.': 'Period',
  '/': 'Slash',
  ';': 'Semicolon',
  "'": 'Quote',
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '\\': 'Backslash',
  '-': 'Minus',
  '=': 'Equal',
  '`': 'Backquote',
  space: 'Space',
  enter: 'Enter',
  esc: 'Escape',
  escape: 'Escape',
  tab: 'Tab',
  backspace: 'Backspace',
  delete: 'Delete',
  up: 'ArrowUp',
  arrowup: 'ArrowUp',
  down: 'ArrowDown',
  arrowdown: 'ArrowDown',
  left: 'ArrowLeft',
  arrowleft: 'ArrowLeft',
  right: 'ArrowRight',
  arrowright: 'ArrowRight',
};

function normalizeSinglePress(press: string): string {
  const parts = press
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  const mapped = parts.map((token, idx) => {
    const lower = token.toLowerCase();
    const isLast = idx === parts.length - 1;
    if (!isLast) {
      if (lower === 'ctrl' || lower === 'control' || lower === 'cmd' || lower === 'mod' || lower === '$mod') {
        return '$mod';
      }
      if (lower === 'shift') return 'Shift';
      if (lower === 'alt' || lower === 'option') return 'Alt';
    }
    if (KEY_CODE_MAP[lower]) return KEY_CODE_MAP[lower];
    if (/^f\d{1,2}$/i.test(token)) return token.toUpperCase();
    if (/^[a-z]$/i.test(token)) return `Key${token.toUpperCase()}`;
    if (/^[0-9]$/.test(token)) return `Digit${token}`;
    return token;
  });
  return mapped.join('+');
}

/** Converts human-readable shortcuts (`Ctrl+Shift+P`, `Ctrl+K Ctrl+S`) to `tinykeys` syntax. */
export function toTinykeysPattern(humanShortcut: string): string {
  return humanShortcut
    .split(/\s+/)
    .map((segment) => segment.trim())
    .filter(Boolean)
    .map(normalizeSinglePress)
    .join(' ');
}

const DISPLAY_KEY_MAP: Record<string, string> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Escape: 'Esc',
  Backspace: '⌫',
  Delete: 'Del',
};

/** Formats canonical shortcut (`Ctrl+Shift+P`) into crisp display badge text (`Ctrl Shift P`, `Alt ↑`). */
export function formatShortcutDisplay(shortcut: string | null | undefined): string {
  if (!shortcut) return '—';
  return shortcut
    .split(/\s+/)
    .map((chord) =>
      chord
        .split('+')
        .map((part) => DISPLAY_KEY_MAP[part] ?? part)
        .join(' '),
    )
    .join(' ');
}

/** Converts a browser KeyboardEvent into a canonical human shortcut string, ignoring lone modifiers. */
export function formatKeyboardEventShortcut(e: KeyboardEvent): string | null {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) {
    return null;
  }
  const mods: string[] = [];
  if (e.ctrlKey || e.metaKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');

  let keyPart = e.key;
  if (keyPart === ' ') keyPart = 'Space';
  else if (/^f\d{1,2}$/i.test(keyPart)) keyPart = keyPart.toUpperCase();
  else if (keyPart.length === 1) keyPart = keyPart.toUpperCase();

  return [...mods, keyPart].join('+');
}

export interface ResolvedBinding {
  command: CommandDefinition;
  shortcut: string | null;
  isCustom: boolean;
  conflictingCommandIds: string[];
}

export interface EffectiveBindingsResult {
  bindings: ResolvedBinding[];
  conflicts: Record<string, string[]>;
}

/** Combines default command bindings with overrides and identifies duplicate active shortcuts. */
export function resolveEffectiveBindings(
  commands: readonly CommandDefinition[],
  overrides: readonly KeybindingOverride[],
): EffectiveBindingsResult {
  const overrideMap = new Map(overrides.map((o) => [o.commandId, o.shortcut]));
  const shortcutToCommands = new Map<string, string[]>();

  const interim = commands.map((command) => {
    const hasOverride = overrideMap.has(command.id);
    const shortcut = hasOverride ? (overrideMap.get(command.id) ?? null) : command.defaultShortcut;
    if (shortcut) {
      const list = shortcutToCommands.get(shortcut) ?? [];
      list.push(command.id);
      shortcutToCommands.set(shortcut, list);
    }
    return { command, shortcut, isCustom: hasOverride };
  });

  const conflicts: Record<string, string[]> = {};
  for (const [shortcut, ids] of shortcutToCommands.entries()) {
    if (ids.length > 1) conflicts[shortcut] = ids;
  }

  const bindings: ResolvedBinding[] = interim.map((item) => ({
    ...item,
    conflictingCommandIds:
      item.shortcut && conflicts[item.shortcut]
        ? conflicts[item.shortcut]!.filter((id) => id !== item.command.id)
        : [],
  }));

  return { bindings, conflicts };
}

/** Attaches tinykeys listeners while letting modifier/F-key app shortcuts work inside CodeMirror and TextField. */
export function bindKeybindings(
  target: Window | Document | HTMLElement,
  entries: ReadonlyArray<{ commandId: string; shortcut: string | null }>,
  handlers: Record<string, (() => void) | undefined>,
): () => void {
  const keyMap: KeybindingsMap = {};
  for (const entry of entries) {
    if (!entry.shortcut) continue;
    const handler = handlers[entry.commandId];
    if (!handler) continue;
    const pattern = toTinykeysPattern(entry.shortcut);
    if (!pattern) continue;
    keyMap[pattern] = (e: KeyboardEvent) => {
      e.preventDefault();
      handler();
    };
  }

  return tinykeys(target, keyMap, {
    ignore: (event: KeyboardEvent) => {
      const el = event.target as HTMLElement | null;
      if (el?.closest?.('[data-shortcut-recorder="true"]')) {
        return true;
      }
      // Allow modifier combinations (Ctrl/Meta/Alt) and function keys (F1-F12) everywhere, including CodeMirror.
      if (event.ctrlKey || event.metaKey || event.altKey || /^F\d{1,2}$/.test(event.key)) {
        return false;
      }
      return true;
    },
  });
}

export function getRecentCommandIds(): string[] {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function') {
      const raw = window.localStorage.getItem(RECENT_COMMANDS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((x): x is string => typeof x === 'string');
        }
      }
    }
  } catch {
    // Fallback to memory list
  }
  return memoryRecentCommands;
}

export function recordRecentCommand(commandId: string): string[] {
  const next = [commandId, ...getRecentCommandIds().filter((id) => id !== commandId)].slice(0, 8);
  memoryRecentCommands = next;
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
      window.localStorage.setItem(RECENT_COMMANDS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors
  }
  return next;
}

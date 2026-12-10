import { describe, expect, it, vi } from 'vitest';
import {
  COMMAND_REGISTRY,
  DEFAULT_KEYBINDING_MAP,
} from '../commands/registry';
import {
  bindKeybindings,
  formatShortcutDisplay,
  resolveEffectiveBindings,
  toTinykeysPattern,
} from './keybindingEngine';

describe('KeybindingEngine & CommandRegistry', () => {
  it('converts human shortcuts and chords into tinykeys patterns and display text', () => {
    expect(toTinykeysPattern('Ctrl+Shift+P')).toBe('$mod+Shift+KeyP');
    expect(toTinykeysPattern('Ctrl+,')).toBe('$mod+Comma');
    expect(toTinykeysPattern('Ctrl+K Ctrl+S')).toBe('$mod+KeyK $mod+KeyS');
    expect(toTinykeysPattern('Shift+F9')).toBe('Shift+F9');
    expect(formatShortcutDisplay('Ctrl+Shift+P')).toBe('Ctrl Shift P');
    expect(formatShortcutDisplay('Alt+ArrowUp')).toBe('Alt ↑');
    expect(formatShortcutDisplay('Alt+ArrowDown')).toBe('Alt ↓');
    expect(formatShortcutDisplay('Alt+ArrowLeft')).toBe('Alt ←');
    expect(formatShortcutDisplay('Alt+ArrowRight')).toBe('Alt →');
  });

  it('merges user overrides and detects conflicting shortcuts', () => {
    const resolved = resolveEffectiveBindings(COMMAND_REGISTRY, [
      { commandId: 'line.sortAsc', shortcut: 'Ctrl+S' },
    ]);
    const sortAsc = resolved.bindings.find((b) => b.command.id === 'line.sortAsc');
    expect(sortAsc?.shortcut).toBe('Ctrl+S');
    expect(sortAsc?.isCustom).toBe(true);
    expect(resolved.conflicts['Ctrl+S']).toContain('file.save');
    expect(resolved.conflicts['Ctrl+S']).toContain('line.sortAsc');
  });

  it('fires bound command handlers via tinykeys including inside contenteditable when modifier is held', () => {
    const fn = vi.fn();
    const div = document.createElement('div');
    div.setAttribute('contenteditable', 'true');
    document.body.appendChild(div);

    const unbind = bindKeybindings(
      window,
      [{ commandId: 'settings.open', shortcut: DEFAULT_KEYBINDING_MAP['settings.open'] ?? 'Ctrl+,' }],
      { 'settings.open': fn },
    );

    const evt = new KeyboardEvent('keydown', {
      key: ',',
      code: 'Comma',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    div.dispatchEvent(evt);
    expect(fn).toHaveBeenCalledTimes(1);

    unbind();
    div.remove();
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../core/config';
import { useSettingsStore } from './settingsStore';

describe('useSettingsStore', () => {
  beforeEach(() => {
    try {
      window.localStorage?.clear?.();
    } catch {
      // Ignore in Node environments without localStorage file
    }
    useSettingsStore.getState().resetSettings();
    useSettingsStore.getState().resetAllKeybindings();
  });

  it('persists updates and hydrates them back from storage', async () => {
    useSettingsStore.getState().updateSettings({
      theme: 'light',
      accentColor: '#9AD69E',
      fontSize: 18,
    });

    useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS }, hydrated: false });
    await useSettingsStore.getState().hydrateFromDisk();

    const loaded = useSettingsStore.getState().settings;
    expect(loaded.theme).toBe('light');
    expect(loaded.accentColor).toBe('#9AD69E');
    expect(loaded.fontSize).toBe(18);
  });

  it('rejects malformed settings JSON while leaving valid settings intact', () => {
    useSettingsStore.getState().updateSettings({ fontSize: 15 });
    const bad = useSettingsStore.getState().applySettingsJson('{ "fontSize": "huge" }');
    expect(bad.ok).toBe(false);
    expect(useSettingsStore.getState().settings.fontSize).toBe(15);

    const good = useSettingsStore.getState().applySettingsJson(JSON.stringify({ theme: 'amoled', fontSize: 16 }));
    expect(good.ok).toBe(true);
    expect(useSettingsStore.getState().settings.theme).toBe('amoled');
    expect(useSettingsStore.getState().settings.fontSize).toBe(16);
  });
});

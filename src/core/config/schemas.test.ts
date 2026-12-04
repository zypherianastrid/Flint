import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseKeybindingsJson, parseSettingsJson } from './schemas';
import { changeAppLanguage, initI18n } from '../i18n';

describe('Zod settings & i18n', () => {
  it('merges partial settings JSON with defaults and rejects invalid values', () => {
    const valid = parseSettingsJson(JSON.stringify({ theme: 'amoled', fontSize: 16, language: 'id' }));
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.theme).toBe('amoled');
      expect(valid.data.fontSize).toBe(16);
      expect(valid.data.language).toBe('id');
      expect(valid.data.indentSize).toBe(DEFAULT_SETTINGS.indentSize);
    }

    const invalid = parseSettingsJson(JSON.stringify({ fontSize: 999 }));
    expect(invalid.ok).toBe(false);
  });

  it('validates keybinding overrides JSON array', () => {
    const parsed = parseKeybindingsJson(
      JSON.stringify([{ commandId: 'file.save', shortcut: 'Ctrl Shift S' }]),
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data).toEqual([{ commandId: 'file.save', shortcut: 'Ctrl Shift S' }]);
    }

    const malformed = parseKeybindingsJson('{not valid json');
    expect(malformed.ok).toBe(false);
  });

  it('switches i18n language cleanly between English and Indonesian', async () => {
    const inst = await initI18n('en');
    expect(inst.t('settings.title')).toBe('SETTINGS');
    expect(inst.t('welcome.tagline')).toBe('Fast, calm, powerful editing');
    expect(inst.t('skipLink')).toBe('Skip to main editor');
    expect(document.documentElement.lang).toBe('en');
    await changeAppLanguage('id');
    expect(inst.t('settings.title')).toBe('PENGATURAN');
    expect(inst.t('menu.file')).toBe('Berkas');
    expect(inst.t('welcome.tagline')).toBe('Penyuntingan cepat, tenang, dan bertenaga');
    expect(inst.t('searchPanel.replaceInFiles')).toBe('Ganti di Berkas');
    expect(inst.t('modals.cancel')).toBe('Batal');
    expect(inst.t('skipLink')).toBe('Lewati ke editor utama');
    expect(document.documentElement.lang).toBe('id');
  });
});

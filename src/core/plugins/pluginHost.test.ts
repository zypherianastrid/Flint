import { describe, expect, it } from 'vitest';
import { parsePluginManifest } from './pluginManifest';
import { BUILTIN_PLUGINS, executePluginCommand } from './pluginHost';

describe('Sandboxed Plugin System', () => {
  it('validates plugin manifests with Zod and rejects missing fields', () => {
    const valid = parsePluginManifest(BUILTIN_PLUGINS[0]);
    expect(valid.ok).toBe(true);

    const invalid = parsePluginManifest({ id: 'bad', name: '' });
    expect(invalid.ok).toBe(false);
  });

  it('executes built-in plugin command safely and respects pluginsEnabled toggle', async () => {
    const res = await executePluginCommand(
      'notepadpeak.word-stats',
      'countWords',
      'hello world from notepadpeak',
      true,
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.toastDescription).toContain('4 words');
    }

    const disabled = await executePluginCommand(
      'notepadpeak.word-stats',
      'countWords',
      'hello',
      false,
    );
    expect(disabled.ok).toBe(false);
  });
});

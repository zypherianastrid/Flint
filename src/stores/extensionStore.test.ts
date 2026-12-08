import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BUILTIN_SANDBOX_CATALOG,
  snippetMatchesLanguage,
  toVscodeThemeOverride,
  useExtensionStore,
} from './extensionStore';

describe('extensionStore (Hybrid Open VSX + Flint Worker)', () => {
  beforeEach(() => {
    useExtensionStore.setState({
      catalog: [...BUILTIN_SANDBOX_CATALOG],
      selectedExtensionId: null,
      activeCategory: 'all',
      searchQuery: '',
      filterText: '',
      loadingCatalog: false,
      installingId: null,
      errorMessage: null,
      activeVscodeThemeId: null,
    });
  });

  it('installs a fallback VS Code theme extension and maps theme tokens accurately', async () => {
    const store = useExtensionStore.getState();
    const dracula = BUILTIN_SANDBOX_CATALOG.find((e) => e.id === 'dracula-theme.theme-dracula')!;
    const installed = await store.installExtension(dracula);
    expect(installed).not.toBeNull();
    expect(installed?.themes.length).toBeGreaterThan(0);

    const catppuccin = BUILTIN_SANDBOX_CATALOG.find((e) => e.id === 'Catppuccin.catppuccin-vsc')!;
    const catInstalled = await store.installExtension(catppuccin);
    expect(catInstalled?.themes.length).toBeGreaterThanOrEqual(2);
    const latte = catInstalled!.themes.find((t) => t.ui_theme === 'light');
    expect(latte).toBeDefined();

    const override = toVscodeThemeOverride(installed!.themes[0]!);
    expect(override.type).toBe('dark');
    expect(override.bg).toBe('#282A36');
    expect(override.accent).toBe('#BD93F9');
    expect(override.selectionBg).toBe('#44475A');

    store.setActiveVscodeThemeId(installed!.themes[0]!.id);
    expect(useExtensionStore.getState().activeVscodeThemeId).toBe(installed!.themes[0]!.id);
  });

  it('matches VS Code language aliases when resolving snippets', () => {
    expect(snippetMatchesLanguage('typescriptreact', 'tsx')).toBe(true);
    expect(snippetMatchesLanguage('javascriptreact', 'jsx')).toBe(true);
    expect(snippetMatchesLanguage('shellscript', 'bash')).toBe(true);
    expect(snippetMatchesLanguage('python', 'rust')).toBe(false);
  });

  it('installs a custom Flint Web Worker manifest and removes it cleanly', async () => {
    const manifestJson = JSON.stringify({
      id: 'local.test-counter',
      name: 'Test Counter Worker',
      version: '1.0.0',
      description: 'Counts characters inside sandboxed worker.',
      permissions: ['editor:read', 'ui:toast'],
      commands: [{ id: 'count', title: 'Count Chars' }],
      workerSource: 'function handle() { return { toastTitle: "OK", toastDescription: "Done" }; }',
    });

    const record = await useExtensionStore.getState().installFromManifestJson(manifestJson);
    expect(record).not.toBeNull();
    expect(record?.id).toBe('local.test-counter');
    expect(record?.compatibility).toBe('worker-native');

    await useExtensionStore.getState().toggleEnabled('local.test-counter');
    expect(
      useExtensionStore.getState().installed.find((r) => r.id === 'local.test-counter')?.enabled,
    ).toBe(false);

    await useExtensionStore.getState().uninstall('local.test-counter');
    expect(
      useExtensionStore.getState().installed.some((r) => r.id === 'local.test-counter'),
    ).toBe(false);
  });

  it('merges Open VSX live search results cleanly when fetch succeeds', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        extensions: [
          {
            namespace: 'enkia',
            name: 'tokyo-night',
            displayName: 'Tokyo Night',
            description: 'Clean dark Visual Studio Code theme',
            version: '1.0.8',
            downloadCount: 520000,
            verified: true,
            categories: ['Themes'],
            files: {
              download: 'https://open-vsx.org/api/enkia/tokyo-night/1.0.8/file/enkia.tokyo-night-1.0.8.vsix',
            },
          },
        ],
      }),
    } as unknown as Response);

    await useExtensionStore.getState().searchCatalog('tokyo night', 'themes');
    const state = useExtensionStore.getState();
    expect(state.catalog.some((e) => e.id === 'enkia.tokyo-night')).toBe(true);
    expect(state.registrySource).toBe('open-vsx');
    fetchSpy.mockRestore();
  });

  it('filters snippets by language for enabled extensions only', () => {
    const snips = useExtensionStore.getState().getSnippetsForLanguage('typescript');
    expect(snips.some((s) => s.prefix === 'flintlog')).toBe(true);
  });
});

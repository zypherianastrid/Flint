import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import {
  commands,
  type InstalledExtensionRecord,
  type InstalledVscodeSnippet,
  type InstalledVscodeTheme,
  type VscodeExtensionDetail,
  type VscodeExtensionSummary,
} from '../core/ipc/bindings';
import { isTauriRuntime } from '../core/ipc/fileService';
import { BUILTIN_PLUGINS } from '../core/plugins';
import type { VscodeColorThemeOverride } from '../themes';

export type ExtensionCategory = 'all' | 'installed' | 'themes' | 'formatters' | 'git';

export const BUILTIN_SANDBOX_CATALOG: readonly VscodeExtensionSummary[] = [
  {
    id: 'flint.prettier-format',
    namespace: 'flint',
    name: 'prettier-format',
    display_name: 'flint-prettier-format',
    description: 'Formats TypeScript, JSON, and Markdown buffers inside an isolated worker.',
    version: '1.2.0',
    download_count: 48200,
    verified: true,
    download_url: '',
    readme_url: null,
    icon_url: null,
    categories: ['Formatters', 'Programming Languages'],
    compatibility: 'worker-native',
    updated_at: '2026-11-20T00:00:00Z',
  },
  {
    id: 'flint.csv-align',
    namespace: 'flint',
    name: 'csv-align',
    display_name: 'flint-csv-align',
    description: 'Aligns delimited columns and previews large tabular CSV files smoothly.',
    version: '0.9.4',
    download_count: 19700,
    verified: true,
    download_url: '',
    readme_url: null,
    icon_url: null,
    categories: ['Other'],
    compatibility: 'worker-native',
    updated_at: '2026-11-18T00:00:00Z',
  },
  {
    id: 'dracula-theme.theme-dracula',
    namespace: 'dracula-theme',
    name: 'theme-dracula',
    display_name: 'Dracula Official',
    description: 'Official Dracula Color Theme from Open VSX (.vsix theme & syntax tokens).',
    version: '2.25.1',
    download_count: 894000,
    verified: true,
    download_url: 'https://open-vsx.org/api/dracula-theme/theme-dracula/2.25.1/file/dracula-theme.theme-dracula-2.25.1.vsix',
    readme_url: null,
    icon_url: null,
    categories: ['Themes'],
    compatibility: 'theme-snippet',
    updated_at: '2026-10-12T00:00:00Z',
  },
  {
    id: 'Catppuccin.catppuccin-vsc',
    namespace: 'Catppuccin',
    name: 'catppuccin-vsc',
    display_name: 'Catppuccin for VS Code',
    description: 'Soothing pastel dark & light color themes packaged as VS Code .vsix.',
    version: '3.17.0',
    download_count: 612000,
    verified: true,
    download_url: 'https://open-vsx.org/api/Catppuccin/catppuccin-vsc/3.17.0/file/Catppuccin.catppuccin-vsc-3.17.0.vsix',
    readme_url: null,
    icon_url: null,
    categories: ['Themes'],
    compatibility: 'theme-snippet',
    updated_at: '2026-11-02T00:00:00Z',
  },
  {
    id: 'rust-lang.rust-analyzer',
    namespace: 'rust-lang',
    name: 'rust-analyzer',
    display_name: 'rust-analyzer',
    description: 'Rust language server (VS Code Node/Extension Host package; inspect manifest in Flint).',
    version: '0.3.2300',
    download_count: 1420000,
    verified: true,
    download_url: '',
    readme_url: null,
    icon_url: null,
    categories: ['Programming Languages', 'Linters'],
    compatibility: 'vscode-host-only',
    updated_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'eamodio.gitlens',
    namespace: 'eamodio',
    name: 'gitlens',
    display_name: 'GitLens — Git supercharged',
    description: 'Commit blame and Git repository inspector from Open VSX.',
    version: '15.6.2',
    download_count: 2350000,
    verified: true,
    download_url: '',
    readme_url: null,
    icon_url: null,
    categories: ['SCM Providers', 'Other'],
    compatibility: 'vscode-host-only',
    updated_at: '2026-11-28T00:00:00Z',
  },
];

const INITIAL_INSTALLED_RECORDS: InstalledExtensionRecord[] = [
  {
    id: 'flint.prettier-format',
    namespace: 'flint',
    name: 'prettier-format',
    display_name: 'flint-prettier-format',
    version: '1.2.0',
    description: 'Formats TypeScript, JSON, and Markdown buffers inside an isolated worker.',
    publisher: 'flint-official',
    enabled: true,
    kind: 'flint-worker',
    compatibility: 'worker-native',
    permissions: ['editor:read', 'editor:replace', 'worker:isolated'],
    install_dir: 'builtin://flint.prettier-format',
    manifest_json: JSON.stringify(
      {
        id: 'flint.prettier-format',
        name: 'flint-prettier-format',
        version: '1.2.0',
        permissions: ['editor:read', 'editor:replace'],
      },
      null,
      2,
    ),
    themes: [],
    snippets: [],
    worker_source:
      'function handle(cmd, text) { if (cmd === "prettyJson") { return { toastTitle: "Formatted", replacementText: JSON.stringify(JSON.parse(text), null, 2) }; } return { error: "Unknown" }; }',
    commands: ['Plugin: Format Buffer'],
    main_entry: null,
    readme: 'Formats JSON and structured buffers safely inside a zero-network Web Worker.',
  },
  {
    id: 'flint.csv-align',
    namespace: 'flint',
    name: 'csv-align',
    display_name: 'flint-csv-align',
    version: '0.9.4',
    description: 'Aligns delimited columns and previews large tabular CSV files smoothly.',
    publisher: 'data-kit',
    enabled: true,
    kind: 'flint-worker',
    compatibility: 'worker-native',
    permissions: ['editor:read', 'worker:isolated'],
    install_dir: 'builtin://flint.csv-align',
    manifest_json: JSON.stringify(
      {
        id: 'flint.csv-align',
        name: 'flint-csv-align',
        version: '0.9.4',
        permissions: ['editor:read'],
      },
      null,
      2,
    ),
    themes: [],
    snippets: [
      {
        language: 'typescript',
        prefix: 'flintlog',
        body: 'console.info("[Flint]", $1);',
        description: 'Structured debug log snippet',
      },
    ],
    worker_source: BUILTIN_PLUGINS[0]!.workerSource,
    commands: ['Plugin: Align CSV Columns'],
    main_entry: null,
    readme: 'Inspects and aligns delimited tabular columns cleanly in an isolated worker.',
  },
];

const ACTIVE_THEME_STORAGE_KEY = 'flint.activeVscodeThemeId';

function readStoredActiveThemeId(): string | null {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      return window.localStorage.getItem(ACTIVE_THEME_STORAGE_KEY);
    }
  } catch {
    // ignore storage restriction
  }
  return null;
}

function writeStoredActiveThemeId(themeId: string | null) {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      if (themeId) window.localStorage.setItem(ACTIVE_THEME_STORAGE_KEY, themeId);
      else window.localStorage.removeItem(ACTIVE_THEME_STORAGE_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

export function snippetMatchesLanguage(snippetLang: string, editorLang: string): boolean {
  const sl = snippetLang.trim().toLowerCase();
  const el = editorLang.trim().toLowerCase();
  if (!sl || sl === '*' || sl === el) return true;
  const aliasMap: Record<string, string> = {
    typescriptreact: 'tsx',
    javascriptreact: 'jsx',
    shellscript: 'bash',
    'c++': 'cpp',
    csharp: 'cs',
    jsonc: 'json',
    docker: 'dockerfile',
  };
  return aliasMap[sl] === el || aliasMap[el] === sl;
}

const FALLBACK_VSIX_THEMES: Record<string, InstalledVscodeTheme[]> = {
  'dracula-theme.theme-dracula': [
    {
      id: 'dracula-theme.theme-dracula#theme-0',
      label: 'Dracula Official',
      ui_theme: 'dark',
      bg: '#282A36',
      bg_lowest: '#21222C',
      panel: '#21222C',
      border: '#44475A',
      tx: '#F8F8F2',
      tx_sec: '#BFBFD0',
      accent: '#BD93F9',
      syn_k: '#FF79C6',
      syn_s: '#F1FA8C',
      syn_f: '#50FA7B',
      syn_c: '#6272A4',
      syn_n: '#BD93F9',
      syn_t: '#8BE9FD',
      selection_bg: '#44475A',
      status_bg: '#191A21',
      tab_active_bg: '#282A36',
      line_num_fg: '#6272A4',
    },
    {
      id: 'dracula-theme.theme-dracula#theme-1',
      label: 'Dracula Soft',
      ui_theme: 'dark',
      bg: '#292A35',
      bg_lowest: '#23242E',
      panel: '#23242E',
      border: '#44475A',
      tx: '#F6F6F4',
      tx_sec: '#B8B8C7',
      accent: '#BF9EEE',
      syn_k: '#F286C4',
      syn_s: '#E7EE98',
      syn_f: '#62E884',
      syn_c: '#7B7F9E',
      syn_n: '#BF9EEE',
      syn_t: '#97E1F1',
      selection_bg: '#44475A',
      status_bg: '#1E1F29',
      tab_active_bg: '#292A35',
      line_num_fg: '#7B7F9E',
    },
  ],
  'Catppuccin.catppuccin-vsc': [
    {
      id: 'Catppuccin.catppuccin-vsc#theme-0',
      label: 'Catppuccin Mocha',
      ui_theme: 'dark',
      bg: '#1E1E2E',
      bg_lowest: '#181825',
      panel: '#181825',
      border: '#313244',
      tx: '#CDD6F4',
      tx_sec: '#A6ADC8',
      accent: '#CBA6F7',
      syn_k: '#CBA6F7',
      syn_s: '#A6E3A1',
      syn_f: '#89B4FA',
      syn_c: '#7F849C',
      syn_n: '#FAB387',
      syn_t: '#F9E2AF',
      selection_bg: '#45475A',
      status_bg: '#11111B',
      tab_active_bg: '#1E1E2E',
      line_num_fg: '#6C7086',
    },
    {
      id: 'Catppuccin.catppuccin-vsc#theme-1',
      label: 'Catppuccin Latte',
      ui_theme: 'light',
      bg: '#EFF1F5',
      bg_lowest: '#E6E9EF',
      panel: '#E6E9EF',
      border: '#CCD0DA',
      tx: '#4C4F69',
      tx_sec: '#6C6F85',
      accent: '#8839EF',
      syn_k: '#8839EF',
      syn_s: '#40A02B',
      syn_f: '#1E66F5',
      syn_c: '#7C7F93',
      syn_n: '#FE640B',
      syn_t: '#DF8E1D',
      selection_bg: '#BCC0CC',
      status_bg: '#DCE0E8',
      tab_active_bg: '#EFF1F5',
      line_num_fg: '#8C8FA1',
    },
  ],
};

export function toVscodeThemeOverride(t: InstalledVscodeTheme): VscodeColorThemeOverride {
  return {
    id: t.id,
    label: t.label,
    type: t.ui_theme === 'light' ? 'light' : 'dark',
    bg: t.bg ?? undefined,
    bgLowest: t.bg_lowest ?? undefined,
    panel: t.panel ?? undefined,
    border: t.border ?? undefined,
    tx: t.tx ?? undefined,
    txSec: t.tx_sec ?? undefined,
    accent: t.accent ?? undefined,
    synK: t.syn_k ?? undefined,
    synS: t.syn_s ?? undefined,
    synF: t.syn_f ?? undefined,
    synC: t.syn_c ?? undefined,
    synN: t.syn_n ?? undefined,
    synT: t.syn_t ?? undefined,
    selectionBg: t.selection_bg ?? undefined,
    statusBg: t.status_bg ?? undefined,
    tabActiveBg: t.tab_active_bg ?? undefined,
    lineNumFg: t.line_num_fg ?? undefined,
  };
}

function classifyCompatibility(categories: string[], name: string, desc: string): string {
  const lowerCats = categories.map((c) => c.toLowerCase());
  const text = `${name} ${desc}`.toLowerCase();
  if (
    lowerCats.some((c) => c.includes('theme') || c.includes('snippet')) ||
    text.includes('theme') ||
    text.includes('snippet')
  ) {
    return 'theme-snippet';
  }
  return 'vscode-host-only';
}

interface ExtensionStoreState {
  catalog: VscodeExtensionSummary[];
  installed: InstalledExtensionRecord[];
  detailsById: Record<string, VscodeExtensionDetail>;
  selectedExtensionId: string | null;
  activeCategory: ExtensionCategory;
  searchQuery: string;
  filterText: string;
  loadingCatalog: boolean;
  installingId: string | null;
  registrySource: 'open-vsx' | 'offline-cache';
  activeVscodeThemeId: string | null;
  errorMessage: string | null;

  hydrateInstalled: () => Promise<void>;
  searchCatalog: (query: string, category?: ExtensionCategory) => Promise<void>;
  selectExtension: (id: string | null, summary?: VscodeExtensionSummary) => Promise<void>;
  installExtension: (summary: VscodeExtensionSummary) => Promise<InstalledExtensionRecord | null>;
  installFromManifestJson: (manifestJson: string) => Promise<InstalledExtensionRecord | null>;
  toggleEnabled: (id: string) => Promise<void>;
  uninstall: (id: string) => Promise<void>;
  setCategory: (category: ExtensionCategory) => void;
  setFilterText: (text: string) => void;
  setActiveVscodeThemeId: (themeId: string | null) => void;
  getSnippetsForLanguage: (languageId: string) => InstalledVscodeSnippet[];
}

export const useExtensionStore = create<ExtensionStoreState>()(
  immer((set, get) => ({
    catalog: [...BUILTIN_SANDBOX_CATALOG],
    installed: [...INITIAL_INSTALLED_RECORDS],
    detailsById: {},
    selectedExtensionId: null,
    activeCategory: 'all',
    searchQuery: '',
    filterText: '',
    loadingCatalog: false,
    installingId: null,
    registrySource: 'open-vsx',
    activeVscodeThemeId: readStoredActiveThemeId(),
    errorMessage: null,

    hydrateInstalled: async () => {
      if (!isTauriRuntime()) return;
      const res = await commands.listInstalledExtensions();
      if (res.status === 'ok') {
        set((s) => {
          const diskIds = new Set(res.data.map((r) => r.id));
          const builtins = INITIAL_INSTALLED_RECORDS.filter((b) => !diskIds.has(b.id));
          s.installed = [...builtins, ...res.data];
        });
      }
    },

    searchCatalog: async (query, category) => {
      const targetCategory = category ?? get().activeCategory;
      set((s) => {
        s.searchQuery = query;
        s.activeCategory = targetCategory;
        s.loadingCatalog = true;
        s.errorMessage = null;
      });

      const apiCategory =
        targetCategory === 'themes'
          ? 'Themes'
          : targetCategory === 'formatters'
            ? 'Formatters'
            : targetCategory === 'git'
              ? 'SCM Providers'
              : null;

      try {
        let remote: VscodeExtensionSummary[] = [];
        if (isTauriRuntime()) {
          const res = await commands.searchVscodeExtensions(query.trim() || 'theme', apiCategory, 0, 18);
          if (res.status === 'ok') {
            remote = res.data;
          } else {
            throw new Error(res.error.message);
          }
        } else if (typeof fetch === 'function') {
          const params = new URLSearchParams({
            query: query.trim() || 'theme',
            size: '18',
            offset: '0',
            sortBy: 'relevance',
            sortOrder: 'desc',
          });
          if (apiCategory) params.set('category', apiCategory);
          const resp = await fetch(`https://open-vsx.org/api/-/search?${params.toString()}`);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const data = (await resp.json()) as {
            extensions?: Array<{
              namespace: string;
              name: string;
              displayName?: string;
              description?: string;
              version?: string;
              downloadCount?: number;
              verified?: boolean;
              timestamp?: string;
              categories?: string[];
              files?: Record<string, string>;
            }>;
          };
          remote = (data.extensions ?? []).map((item) => {
            const displayName = item.displayName || item.name;
            const description = item.description || '';
            const cats = item.categories ?? [];
            return {
              id: `${item.namespace}.${item.name}`,
              namespace: item.namespace,
              name: item.name,
              display_name: displayName,
              description,
              version: item.version || '0.0.0',
              download_count: item.downloadCount ?? 0,
              verified: Boolean(item.verified),
              download_url: item.files?.download ?? '',
              readme_url: item.files?.readme ?? null,
              icon_url: item.files?.icon ?? null,
              categories: cats,
              compatibility: classifyCompatibility(cats, displayName, description),
              updated_at: item.timestamp ?? '',
            };
          });
        }

        const remoteIds = new Set(remote.map((r) => r.id));
        const q = query.trim().toLowerCase();
        const matchingLocal = BUILTIN_SANDBOX_CATALOG.filter(
          (item) =>
            !remoteIds.has(item.id) &&
            (!q ||
              item.display_name.toLowerCase().includes(q) ||
              item.description.toLowerCase().includes(q) ||
              item.id.toLowerCase().includes(q)),
        );

        set((s) => {
          s.catalog = [...matchingLocal, ...remote];
          s.registrySource = 'open-vsx';
          s.loadingCatalog = false;
        });
      } catch (err) {
        const q = query.trim().toLowerCase();
        const fallback = BUILTIN_SANDBOX_CATALOG.filter(
          (item) =>
            !q ||
            item.display_name.toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q),
        );
        set((s) => {
          s.catalog = fallback;
          s.registrySource = 'offline-cache';
          s.loadingCatalog = false;
          s.errorMessage = err instanceof Error ? err.message : String(err);
        });
      }
    },

    selectExtension: async (id, summary) => {
      set((s) => {
        s.selectedExtensionId = id;
      });
      if (!id) return;
      if (get().detailsById[id]) return;

      const candidate =
        summary ??
        get().catalog.find((c) => c.id === id) ??
        BUILTIN_SANDBOX_CATALOG.find((c) => c.id === id);
      if (!candidate) return;

      if (candidate.compatibility === 'worker-native') {
        const installedRec = get().installed.find((i) => i.id === id);
        set((s) => {
          s.detailsById[id] = {
            summary: candidate,
            readme_markdown: installedRec?.readme || candidate.description,
            permissions: installedRec?.permissions ?? ['editor:read', 'worker:isolated'],
            versions: [candidate.version],
            homepage: null,
            repository: null,
            license: 'MIT',
          };
        });
        return;
      }

      if (isTauriRuntime()) {
        const res = await commands.getVscodeExtensionDetail(candidate.namespace, candidate.name);
        if (res.status === 'ok') {
          set((s) => {
            s.detailsById[id] = res.data;
          });
          return;
        }
      }

      set((s) => {
        s.detailsById[id] = {
          summary: candidate,
          readme_markdown: candidate.description,
          permissions:
            candidate.compatibility === 'theme-snippet'
              ? ['theme:palette', 'editor:snippets']
              : ['vscode:host-api'],
          versions: [candidate.version],
          homepage: `https://open-vsx.org/extension/${candidate.namespace}/${candidate.name}`,
          repository: null,
          license: null,
        };
      });
    },

    installExtension: async (summary) => {
      set((s) => {
        s.installingId = summary.id;
        s.errorMessage = null;
      });
      try {
        let record: InstalledExtensionRecord | null = null;
        if (isTauriRuntime() && summary.compatibility !== 'worker-native') {
          const res = await commands.installVscodeExtension(
            summary.namespace,
            summary.name,
            summary.version,
            summary.download_url || null,
          );
          if (res.status === 'error') throw new Error(res.error.message);
          record = res.data;
        } else {
          record = {
            id: summary.id,
            namespace: summary.namespace,
            name: summary.name,
            display_name: summary.display_name,
            version: summary.version,
            description: summary.description,
            publisher: summary.namespace,
            enabled: true,
            kind: summary.compatibility === 'worker-native' ? 'flint-worker' : 'vscode-vsix',
            compatibility: summary.compatibility,
            permissions:
              summary.compatibility === 'worker-native'
                ? ['editor:read', 'worker:isolated']
                : summary.compatibility === 'theme-snippet'
                  ? ['theme:palette', 'editor:snippets']
                  : ['vscode:host-api'],
            install_dir: `extensions/${summary.id}`,
            manifest_json: JSON.stringify(
              {
                name: summary.name,
                publisher: summary.namespace,
                version: summary.version,
                displayName: summary.display_name,
                compatibility: summary.compatibility,
              },
              null,
              2,
            ),
            themes: FALLBACK_VSIX_THEMES[summary.id] ?? [],
            snippets:
              summary.id === 'Catppuccin.catppuccin-vsc' || summary.id === 'dracula-theme.theme-dracula'
                ? [
                    {
                      language: 'typescript',
                      prefix: 'fnasync',
                      body: 'export async function $1(): Promise<void> {\n  $2\n}',
                      description: 'Async exported TypeScript function',
                    },
                  ]
                : [],
            worker_source:
              summary.compatibility === 'worker-native' ? BUILTIN_PLUGINS[0]!.workerSource : null,
            commands: [],
            main_entry: null,
            readme: summary.description,
          };
        }

        set((s) => {
          s.installed = [record!, ...s.installed.filter((x) => x.id !== record!.id)];
          s.installingId = null;
        });
        return record;
      } catch (err) {
        set((s) => {
          s.installingId = null;
          s.errorMessage = err instanceof Error ? err.message : String(err);
        });
        return null;
      }
    },

    installFromManifestJson: async (manifestJson) => {
      try {
        let record: InstalledExtensionRecord;
        if (isTauriRuntime()) {
          const res = await commands.installFlintManifestExtension(manifestJson);
          if (res.status === 'error') throw new Error(res.error.message);
          record = res.data;
        } else {
          const parsed = JSON.parse(manifestJson) as {
            id?: string;
            name?: string;
            version?: string;
            description?: string;
            permissions?: string[];
            workerSource?: string;
          };
          if (!parsed.id || !parsed.workerSource) {
            throw new Error("Manifest must include 'id' and 'workerSource'");
          }
          const [ns = 'local', shortName = parsed.id] = parsed.id.split('.');
          record = {
            id: parsed.id,
            namespace: ns,
            name: shortName,
            display_name: parsed.name || parsed.id,
            version: parsed.version || '1.0.0',
            description: parsed.description || 'Custom sandboxed worker extension',
            publisher: ns,
            enabled: true,
            kind: 'flint-worker',
            compatibility: 'worker-native',
            permissions: parsed.permissions ?? ['editor:read', 'worker:isolated'],
            install_dir: `local/${parsed.id}`,
            manifest_json: manifestJson,
            themes: [],
            snippets: [],
            worker_source: parsed.workerSource,
            commands: [],
            main_entry: null,
            readme: parsed.description || '',
          };
        }

        set((s) => {
          s.installed = [record, ...s.installed.filter((x) => x.id !== record.id)];
          s.errorMessage = null;
        });
        return record;
      } catch (err) {
        set((s) => {
          s.errorMessage = err instanceof Error ? err.message : String(err);
        });
        return null;
      }
    },

    toggleEnabled: async (id) => {
      const target = get().installed.find((e) => e.id === id);
      if (!target) return;
      const nextEnabled = !target.enabled;
      if (isTauriRuntime() && !target.install_dir.startsWith('builtin://')) {
        await commands.setExtensionEnabled(id, nextEnabled);
      }
      set((s) => {
        const rec = s.installed.find((e) => e.id === id);
        if (rec) rec.enabled = nextEnabled;
      });
    },

    uninstall: async (id) => {
      const target = get().installed.find((e) => e.id === id);
      if (target && isTauriRuntime() && !target.install_dir.startsWith('builtin://')) {
        await commands.uninstallExtension(id);
      }
      set((s) => {
        s.installed = s.installed.filter((e) => e.id !== id);
        if (s.activeVscodeThemeId?.startsWith(`${id}#`)) {
          s.activeVscodeThemeId = null;
        }
      });
    },

    setCategory: (category) =>
      set((s) => {
        s.activeCategory = category;
      }),

    setFilterText: (text) =>
      set((s) => {
        s.filterText = text;
      }),

    setActiveVscodeThemeId: (themeId) => {
      writeStoredActiveThemeId(themeId);
      set((s) => {
        s.activeVscodeThemeId = themeId;
      });
    },

    getSnippetsForLanguage: (languageId) => {
      const out: InstalledVscodeSnippet[] = [];
      for (const ext of get().installed) {
        if (!ext.enabled) continue;
        for (const snip of ext.snippets) {
          if (snippetMatchesLanguage(snip.language, languageId)) {
            out.push(snip);
          }
        }
      }
      return out;
    },
  })),
);

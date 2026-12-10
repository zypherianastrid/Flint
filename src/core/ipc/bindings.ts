// Typed IPC contract matching src-tauri/src/commands/ (tauri-specta).
import { invoke } from '@tauri-apps/api/core';

export type AppError =
  | { kind: 'Io'; message: string }
  | { kind: 'InvalidPath'; message: string }
  | { kind: 'Encoding'; message: string }
  | { kind: 'Search'; message: string }
  | { kind: 'Serialization'; message: string }
  | { kind: 'NotFound'; message: string }
  | { kind: 'Internal'; message: string };

export interface AppInfo {
  name: string;
  version: string;
  os: string;
  arch: string;
}

export type FileEncoding =
  | 'utf8'
  | 'utf8_bom'
  | 'utf16_le'
  | 'utf16_be'
  | 'windows1252'
  | 'iso88591'
  | 'shift_jis'
  | 'gbk'
  | 'windows1251';

export type LineEnding = 'LF' | 'CRLF' | 'CR';

export type HashAlgorithm = 'md5' | 'sha1' | 'sha256';

export interface FileReadResult {
  path: string;
  content: string;
  encoding: FileEncoding;
  eol: LineEnding;
  size_bytes: number;
  is_huge_file: boolean;
  is_binary: boolean;
}

export interface HugeChunkResult {
  content: string;
  offset: number;
  bytes_read: number;
  total_bytes: number;
}

export interface OpenTabInput {
  id: string;
  path: string | null;
  title: string;
  content: string;
}

export type SearchScope =
  | { kind: 'current_file'; path: string; content: string | null }
  | { kind: 'open_tabs'; tabs: OpenTabInput[] }
  | { kind: 'folder'; root: string; include_globs: string[]; exclude_globs: string[] };

export interface SearchOptions {
  query: string;
  regex: boolean;
  match_case: boolean;
  whole_word: boolean;
  multiline: boolean;
  extended_escapes: boolean;
  scope: SearchScope;
}

export interface SearchHit {
  search_id: string;
  file_path: string;
  display_name: string;
  line: number;
  column: number;
  match_len: number;
  line_text: string;
  match_text: string;
}

export interface SearchProgress {
  search_id: string;
  files_scanned: number;
  total_matches: number;
}

export interface SearchSummary {
  search_id: string;
  total_matches: number;
  files_matched: number;
  files_scanned: number;
  elapsed_ms: number;
  cancelled: boolean;
}

export interface ReplaceInFilesResult {
  files_modified: number;
  replacements_made: number;
  elapsed_ms: number;
}

export type ConfigFileKind = 'settings' | 'keybindings';

export interface ConfigPaths {
  config_dir: string;
  settings_path: string;
  keybindings_path: string;
}

export interface ConfigFileReadResult {
  path: string;
  exists: boolean;
  content: string;
}

export interface WorkspaceEntry {
  path: string;
  parent_path: string;
  name: string;
  is_dir: boolean;
  depth: number;
}

export interface DiffSummary {
  changes: number;
  insertions: number;
  deletions: number;
  unified: string;
}

export interface WorkspaceChangeEvent {
  root: string;
  paths: string[];
}

export interface BinaryChunkResult {
  bytes: number[];
  offset: number;
  total_bytes: number;
}

export interface TerminalDataEvent {
  session_id: string;
  data: string;
}

export type VscodeExtensionSummary = {
  id: string;
  namespace: string;
  name: string;
  display_name: string;
  description: string;
  version: string;
  download_count: number;
  verified: boolean;
  download_url: string;
  readme_url: string | null;
  icon_url: string | null;
  categories: string[];
  compatibility: string;
  updated_at: string;
};

export type VscodeExtensionDetail = {
  summary: VscodeExtensionSummary;
  readme_markdown: string;
  permissions: string[];
  versions: string[];
  homepage: string | null;
  repository: string | null;
  license: string | null;
};

export type InstalledVscodeTheme = {
  id: string;
  label: string;
  ui_theme: string;
  bg: string | null;
  bg_lowest: string | null;
  panel: string | null;
  border: string | null;
  tx: string | null;
  tx_sec: string | null;
  accent: string | null;
  syn_k: string | null;
  syn_s: string | null;
  syn_f: string | null;
  syn_c: string | null;
  syn_n: string | null;
  syn_t: string | null;
  selection_bg: string | null;
  status_bg: string | null;
  tab_active_bg: string | null;
  line_num_fg: string | null;
};

export type InstalledVscodeSnippet = {
  language: string;
  prefix: string;
  body: string;
  description: string;
};

export type InstalledExtensionRecord = {
  id: string;
  namespace: string;
  name: string;
  display_name: string;
  version: string;
  description: string;
  publisher: string;
  enabled: boolean;
  kind: string;
  compatibility: string;
  permissions: string[];
  install_dir: string;
  manifest_json: string;
  themes: InstalledVscodeTheme[];
  snippets: InstalledVscodeSnippet[];
  worker_source: string | null;
  commands: string[];
  main_entry: string | null;
  readme: string;
};

export type ExtHostStatus = {
  available: boolean;
  running: boolean;
  runtime_name: string;
  runtime_path: string | null;
  activated_ids: string[];
  registered_commands: string[];
};

export type ExtHostActivateResult = {
  extension_id: string;
  commands: string[];
};

export type LspServerStatus = {
  language_id: string;
  server_name: string;
  command: string;
  available: boolean;
  running: boolean;
  source: string;
};

export type LspDiagnostic = {
  start_line: number;
  start_col: number;
  end_line: number;
  end_col: number;
  severity: 'error' | 'warning' | 'info' | 'hint' | string;
  message: string;
  source: string;
};

export type LspCompletionItem = {
  label: string;
  detail: string | null;
  kind: string;
  insert_text: string | null;
  documentation: string | null;
};

export type LspHoverResult = {
  contents: string;
  start_line: number | null;
  start_col: number | null;
  end_line: number | null;
  end_col: number | null;
};

export type LspLocation = {
  uri: string;
  line: number;
  column: number;
};

export type LspTextEdit = {
  start_line: number;
  start_col: number;
  end_line: number;
  end_col: number;
  new_text: string;
};

export type Result<T, E> = { status: 'ok'; data: T } | { status: 'error'; error: E };

async function invokeResult<T>(cmd: string, args?: Record<string, unknown>): Promise<Result<T, AppError>> {
  try {
    return { status: 'ok', data: await invoke<T>(cmd, args) };
  } catch (e) {
    return { status: 'error', error: e as AppError };
  }
}

export const commands = {
  getAppInfo: () => invokeResult<AppInfo>('get_app_info'),
  getStartupPaths: () => invokeResult<string[]>('get_startup_paths'),
  getSystemAccentColor: () => invokeResult<string | null>('get_system_accent_color'),
  readFileText: (path: string) => invokeResult<FileReadResult>('read_file_text', { path }),
  readFileTextForce: (path: string, forceText: boolean) =>
    invokeResult<FileReadResult>('read_file_text_force', { path, forceText }),
  readHugeFileChunk: (path: string, offset: number, maxBytes: number) =>
    invokeResult<HugeChunkResult>('read_huge_file_chunk', { path, offset, maxBytes }),
  writeFileText: (path: string, content: string, encoding: FileEncoding, eol: LineEnding) =>
    invokeResult<number>('write_file_text', { path, content, encoding, eol }),
  hashText: (algorithm: HashAlgorithm, text: string) =>
    invokeResult<string>('hash_text', { algorithm, text }),
  exportHtmlDocument: (path: string, html: string) =>
    invokeResult<void>('export_html_document', { path, html }),
  searchStart: (searchId: string, options: SearchOptions) =>
    invokeResult<SearchSummary>('search_start', { searchId, options }),
  searchCancel: (searchId: string) =>
    invokeResult<boolean>('search_cancel', { searchId }),
  replaceInFiles: (options: SearchOptions, replacement: string, preserveCase: boolean) =>
    invokeResult<ReplaceInFilesResult>('replace_in_files', { options, replacement, preserveCase }),
  getConfigPaths: () => invokeResult<ConfigPaths>('get_config_paths'),
  readConfigFile: (kind: ConfigFileKind) => invokeResult<ConfigFileReadResult>('read_config_file', { kind }),
  writeConfigFile: (kind: ConfigFileKind, content: string) =>
    invokeResult<string>('write_config_file', { kind, content }),
  listDirectoryTree: (root: string, maxDepth: number) =>
    invokeResult<WorkspaceEntry[]>('list_directory_tree', { root, maxDepth }),
  createFsEntry: (path: string, isDir: boolean) =>
    invokeResult<void>('create_fs_entry', { path, isDir }),
  renameFsEntry: (oldPath: string, newPath: string) =>
    invokeResult<void>('rename_fs_entry', { oldPath, newPath }),
  deleteFsEntry: (path: string) =>
    invokeResult<void>('delete_fs_entry', { path }),
  getGitBranch: (path: string) =>
    invokeResult<string | null>('get_git_branch', { path }),
  getGitHeadContent: (path: string) =>
    invokeResult<string | null>('get_git_head_content', { path }),
  computeDiffSummary: (left: string, right: string) =>
    invokeResult<DiffSummary>('compute_diff_summary', { left, right }),
  watchWorkspaceStart: (root: string) =>
    invokeResult<void>('watch_workspace_start', { root }),
  watchWorkspaceStop: () => invokeResult<void>('watch_workspace_stop'),
  loadSessionState: () => invokeResult<string | null>('load_session_state'),
  saveSessionState: (content: string) => invokeResult<void>('save_session_state', { content }),
  readFileBytes: (path: string, offset: number, maxBytes: number) =>
    invokeResult<BinaryChunkResult>('read_file_bytes', { path, offset, maxBytes }),
  terminalSpawn: (shell: string | null, cwd: string | null, cols: number, rows: number) =>
    invokeResult<string>('terminal_spawn', { shell, cwd, cols, rows }),
  terminalWrite: (sessionId: string, data: string) =>
    invokeResult<void>('terminal_write', { sessionId, data }),
  terminalResize: (sessionId: string, cols: number, rows: number) =>
    invokeResult<void>('terminal_resize', { sessionId, cols, rows }),
  terminalKill: (sessionId: string) => invokeResult<boolean>('terminal_kill', { sessionId }),
  searchVscodeExtensions: (query: string, category: string | null, offset: number, size: number) =>
    invokeResult<VscodeExtensionSummary[]>('search_vscode_extensions', { query, category, offset, size }),
  getVscodeExtensionDetail: (namespace: string, name: string) =>
    invokeResult<VscodeExtensionDetail>('get_vscode_extension_detail', { namespace, name }),
  installVscodeExtension: (
    namespace: string,
    name: string,
    version: string | null,
    downloadUrl: string | null,
  ) =>
    invokeResult<InstalledExtensionRecord>('install_vscode_extension', {
      namespace,
      name,
      version,
      downloadUrl,
    }),
  listInstalledExtensions: () =>
    invokeResult<InstalledExtensionRecord[]>('list_installed_extensions'),
  setExtensionEnabled: (id: string, enabled: boolean) =>
    invokeResult<InstalledExtensionRecord>('set_extension_enabled', { id, enabled }),
  uninstallExtension: (id: string) =>
    invokeResult<void>('uninstall_extension', { id }),
  installFlintManifestExtension: (manifestJson: string) =>
    invokeResult<InstalledExtensionRecord>('install_flint_manifest_extension', { manifestJson }),
  lspDetectServers: () => invokeResult<LspServerStatus[]>('lsp_detect_servers'),
  lspStart: (languageId: string, workspaceRoot: string | null, commandOverride: string | null) =>
    invokeResult<LspServerStatus>('lsp_start', { languageId, workspaceRoot, commandOverride }),
  lspNotifyDocument: (
    languageId: string,
    filePath: string,
    version: number,
    text: string,
    kind: 'open' | 'change' | 'close',
  ) =>
    invokeResult<void>('lsp_notify_document', { languageId, filePath, version, text, kind }),
  lspRequestCompletion: (languageId: string, filePath: string, line: number, character: number) =>
    invokeResult<LspCompletionItem[]>('lsp_request_completion', { languageId, filePath, line, character }),
  lspRequestHover: (languageId: string, filePath: string, line: number, character: number) =>
    invokeResult<LspHoverResult | null>('lsp_request_hover', { languageId, filePath, line, character }),
  lspRequestDefinition: (languageId: string, filePath: string, line: number, character: number) =>
    invokeResult<LspLocation[]>('lsp_request_definition', { languageId, filePath, line, character }),
  lspRequestFormat: (languageId: string, filePath: string, tabSize: number, insertSpaces: boolean) =>
    invokeResult<LspTextEdit[]>('lsp_request_format', { languageId, filePath, tabSize, insertSpaces }),
  lspStop: (languageId: string) => invokeResult<boolean>('lsp_stop', { languageId }),
  extHostStatus: () => invokeResult<ExtHostStatus>('ext_host_status'),
  extHostStart: (workspaceRoot: string | null) =>
    invokeResult<ExtHostStatus>('ext_host_start', { workspaceRoot }),
  extHostActivateExtension: (extensionId: string, installDir: string, mainEntry: string) =>
    invokeResult<ExtHostActivateResult>('ext_host_activate_extension', {
      extensionId,
      installDir,
      mainEntry,
    }),
  extHostExecuteCommand: (commandId: string) =>
    invokeResult<string>('ext_host_execute_command', { commandId }),
  extHostSyncDocument: (filePath: string, languageId: string, text: string, version: number) =>
    invokeResult<void>('ext_host_sync_document', { filePath, languageId, text, version }),
  extHostRequestCompletions: (filePath: string, line: number, character: number) =>
    invokeResult<LspCompletionItem[]>('ext_host_request_completions', { filePath, line, character }),
  extHostRequestFormat: (filePath: string, tabSize: number, insertSpaces: boolean) =>
    invokeResult<LspTextEdit[]>('ext_host_request_format', { filePath, tabSize, insertSpaces }),
  extHostStop: () => invokeResult<boolean>('ext_host_stop'),
  isE2eMode: () => invokeResult<boolean>('is_e2e_mode'),
  getE2eDialogOverride: (kind: string) =>
    invokeResult<string | null>('get_e2e_dialog_override', { kind }),
};

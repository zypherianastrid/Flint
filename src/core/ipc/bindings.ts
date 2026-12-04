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
  readFileText: (path: string) => invokeResult<FileReadResult>('read_file_text', { path }),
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
  isE2eMode: () => invokeResult<boolean>('is_e2e_mode'),
  getE2eDialogOverride: (kind: string) =>
    invokeResult<string | null>('get_e2e_dialog_override', { kind }),
};

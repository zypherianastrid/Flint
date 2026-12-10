import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import { commands, type DiffSummary, type WorkspaceChangeEvent, type WorkspaceEntry } from './bindings';
import { isTauriRuntime, resolveE2eDialog } from './fileService';

const SAMPLE_ROOT = 'flint';

interface VirtualEntry {
  path: string;
  parent_path: string;
  name: string;
  is_dir: boolean;
  depth: number;
  content?: string;
}

const virtualWorkspaceEntries: VirtualEntry[] = [
  { path: `${SAMPLE_ROOT}/src`, parent_path: SAMPLE_ROOT, name: 'src', is_dir: true, depth: 1 },
  {
    path: `${SAMPLE_ROOT}/src/search.ts`,
    parent_path: `${SAMPLE_ROOT}/src`,
    name: 'search.ts',
    is_dir: false,
    depth: 2,
    content: 'export async function searchInFiles() {\n  return [];\n}\n',
  },
  {
    path: `${SAMPLE_ROOT}/src/editor.tsx`,
    parent_path: `${SAMPLE_ROOT}/src`,
    name: 'editor.tsx',
    is_dir: false,
    depth: 2,
    content: 'export function Editor() {\n  return null;\n}\n',
  },
  {
    path: `${SAMPLE_ROOT}/README.md`,
    parent_path: SAMPLE_ROOT,
    name: 'README.md',
    is_dir: false,
    depth: 1,
    content: '# Flint\nMinimalist desktop text/code editor.\n',
  },
];

export async function pickWorkspaceFolder(): Promise<string | null> {
  if (isTauriRuntime()) {
    const e2e = await resolveE2eDialog('open_folder');
    const selected = e2e.handled
      ? e2e.path
      : await openDialog({ directory: true, multiple: false });
    if (typeof selected === 'string') return selected;
    return null;
  }
  return SAMPLE_ROOT;
}

export async function listWorkspaceDirectory(root: string, maxDepth = 4): Promise<WorkspaceEntry[]> {
  if (isTauriRuntime()) {
    const res = await commands.listDirectoryTree(root, maxDepth);
    if (res.status === 'ok') return res.data;
    throw new Error(res.error.message);
  }
  return virtualWorkspaceEntries
    .filter((e) => e.depth <= maxDepth)
    .map(({ path, parent_path, name, is_dir, depth }) => ({
      path,
      parent_path,
      name,
      is_dir,
      depth,
    }));
}

export function readVirtualWorkspaceFile(path: string): string | null {
  const hit = virtualWorkspaceEntries.find((e) => !e.is_dir && e.path === path);
  return hit?.content ?? null;
}

export async function createWorkspaceEntry(path: string, isDir: boolean): Promise<void> {
  if (isTauriRuntime()) {
    const res = await commands.createFsEntry(path, isDir);
    if (res.status === 'error') throw new Error(res.error.message);
    return;
  }
  if (virtualWorkspaceEntries.some((e) => e.path === path)) return;
  const parts = path.split('/');
  const name = parts[parts.length - 1] ?? path;
  const parent_path = parts.slice(0, -1).join('/') || SAMPLE_ROOT;
  virtualWorkspaceEntries.push({
    path,
    parent_path,
    name,
    is_dir: isDir,
    depth: Math.max(1, parts.length - 1),
    content: isDir ? undefined : '',
  });
}

export async function renameWorkspaceEntry(oldPath: string, newPath: string): Promise<void> {
  if (isTauriRuntime()) {
    const res = await commands.renameFsEntry(oldPath, newPath);
    if (res.status === 'error') throw new Error(res.error.message);
    return;
  }
  for (const item of virtualWorkspaceEntries) {
    if (item.path === oldPath) {
      item.path = newPath;
      const parts = newPath.split('/');
      item.name = parts[parts.length - 1] ?? newPath;
      item.parent_path = parts.slice(0, -1).join('/') || SAMPLE_ROOT;
    } else if (item.path.startsWith(`${oldPath}/`)) {
      const rest = item.path.slice(oldPath.length);
      item.path = `${newPath}${rest}`;
      const parts = item.path.split('/');
      item.parent_path = parts.slice(0, -1).join('/');
    }
  }
}

export async function deleteWorkspaceEntry(path: string): Promise<void> {
  if (isTauriRuntime()) {
    const res = await commands.deleteFsEntry(path);
    if (res.status === 'error') throw new Error(res.error.message);
    return;
  }
  for (let i = virtualWorkspaceEntries.length - 1; i >= 0; i--) {
    const entry = virtualWorkspaceEntries[i];
    if (entry && (entry.path === path || entry.path.startsWith(`${path}/`))) {
      virtualWorkspaceEntries.splice(i, 1);
    }
  }
}

export async function fetchGitBranch(path: string): Promise<string | null> {
  if (isTauriRuntime()) {
    const res = await commands.getGitBranch(path);
    if (res.status === 'ok') return res.data;
    return null;
  }
  return 'main';
}

export async function fetchGitHeadContent(path: string): Promise<string | null> {
  if (isTauriRuntime()) {
    const res = await commands.getGitHeadContent(path);
    if (res.status === 'ok') return res.data;
  }
  return null;
}

export async function computeTextDiffSummary(left: string, right: string): Promise<DiffSummary | null> {
  if (isTauriRuntime()) {
    const res = await commands.computeDiffSummary(left, right);
    if (res.status === 'ok') return res.data;
  }
  return null;
}

export async function startWorkspaceWatch(
  root: string,
  onChanged: (event: WorkspaceChangeEvent) => void,
): Promise<() => void> {
  if (!isTauriRuntime()) {
    return () => {};
  }
  await commands.watchWorkspaceStart(root);
  const unlisten: UnlistenFn = await listen<WorkspaceChangeEvent>('workspace:changed', (ev) => {
    onChanged(ev.payload);
  });
  return () => {
    unlisten();
    void commands.watchWorkspaceStop();
  };
}

import { z } from 'zod';
import { commands, type FileEncoding, type LineEnding } from '../ipc';
import { isTauriRuntime } from '../ipc/fileService';

const SESSION_STORAGE_KEY = 'flint:session:v1';
let memorySessionSnapshot: string | null = null;

export const SessionTabSchema = z.object({
  id: z.string(),
  path: z.string().nullable(),
  title: z.string(),
  content: z.string(),
  savedContent: z.string(),
  isDirty: z.boolean(),
  isPinned: z.boolean(),
  encoding: z.string(),
  eol: z.enum(['LF', 'CRLF', 'CR']),
  language: z.string(),
  indentSize: z.number().int().min(1).max(16),
  useSpaces: z.boolean(),
  wordWrap: z.boolean(),
  showWhitespace: z.boolean(),
  showMinimap: z.boolean(),
  spellCheck: z.boolean(),
  cursorLine: z.number().int().min(1),
  cursorCol: z.number().int().min(1),
  zoomPct: z.number().int().min(60).max(240),
  bookmarks: z.array(z.number().int().min(1)),
});

export const SessionSnapshotSchema = z.object({
  tabs: z.array(SessionTabSchema),
  activeTabId: z.string().nullable(),
  secondaryTabId: z.string().nullable(),
  splitMode: z.enum(['none', 'horizontal', 'vertical']),
  sidebarVisible: z.boolean(),
  toolbarVisible: z.boolean(),
  workspaceRoot: z.string().nullable().optional(),
  recentFiles: z
    .array(
      z.object({
        path: z.string(),
        title: z.string(),
        folder: z.string(),
      }),
    )
    .optional(),
});

export type SessionTabSnapshot = z.infer<typeof SessionTabSchema> & {
  encoding: FileEncoding;
  eol: LineEnding;
};

export type SessionSnapshot = z.infer<typeof SessionSnapshotSchema>;

export async function saveSessionSnapshot(snapshot: SessionSnapshot): Promise<void> {
  if (snapshot.tabs.length === 0 && memorySessionSnapshot === null) {
    // Nothing substantive to persist
  }
  const payload = JSON.stringify(snapshot);
  if (payload === memorySessionSnapshot) return;
  memorySessionSnapshot = payload;
  if (isTauriRuntime()) {
    await commands.saveSessionState(payload);
    return;
  }
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
      window.localStorage.setItem(SESSION_STORAGE_KEY, payload);
    }
  } catch {
    // Fallback already stored in memory
  }
}

export function clearSessionSnapshot(): void {
  memorySessionSnapshot = null;
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.removeItem === 'function') {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function loadSessionSnapshot(): Promise<SessionSnapshot | null> {
  let raw: string | null = null;
  if (isTauriRuntime()) {
    const res = await commands.loadSessionState();
    if (res.status === 'ok') raw = res.data;
  } else {
    try {
      if (typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function') {
        raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
      }
    } catch {
      raw = null;
    }
    if (raw === null) raw = memorySessionSnapshot;
  }

  if (!raw) return null;
  try {
    const parsed = SessionSnapshotSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

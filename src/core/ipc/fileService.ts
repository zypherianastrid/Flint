import { open as openDialog, save as saveDialog } from '@tauri-apps/plugin-dialog';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { commands, type FileEncoding, type FileReadResult, type HashAlgorithm, type LineEnding } from './bindings';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function extractFileName(filePath: string): string {
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] || filePath;
}

export async function resolveE2eDialog(kind: 'open_file' | 'save_file' | 'open_folder' | 'export_html'): Promise<{ handled: boolean; path: string | null }> {
  if (!isTauriRuntime()) return { handled: false, path: null };
  const res = await commands.getE2eDialogOverride(kind);
  if (res.status === 'ok' && res.data !== null) {
    return {
      handled: true,
      path: res.data === '__CANCEL__' ? null : res.data,
    };
  }
  return { handled: false, path: null };
}

export async function pickAndOpenFile(): Promise<FileReadResult | null> {
  if (isTauriRuntime()) {
    const e2e = await resolveE2eDialog('open_file');
    const selected = e2e.handled
      ? e2e.path
      : await openDialog({ multiple: false, directory: false });
    if (!selected || typeof selected !== 'string') return null;
    const res = await commands.readFileText(selected);
    if (res.status === 'error') {
      throw new Error(res.error.message);
    }
    return res.data;
  }

  // Browser preview fallback using File System Access API when available
  const picker = (window as unknown as {
    showOpenFilePicker?: () => Promise<Array<{ getFile: () => Promise<File> }>>;
  }).showOpenFilePicker;
  if (typeof picker === 'function') {
    const [handle] = await picker();
    if (!handle) return null;
    const file = await handle.getFile();
    const slice = new Uint8Array(await file.slice(0, 8192).arrayBuffer());
    const hasNul = slice.some((b) => b === 0);
    if (hasNul) {
      return {
        path: file.name,
        content: '',
        encoding: 'utf8',
        eol: 'LF',
        size_bytes: file.size,
        is_huge_file: file.size >= 10 * 1024 * 1024,
        is_binary: true,
      };
    }
    const content = await file.text();
    return {
      path: file.name,
      content: content.replace(/\r\n/g, '\n').replace(/\r/g, '\n'),
      encoding: 'utf8',
      eol: content.includes('\r\n') ? 'CRLF' : 'LF',
      size_bytes: file.size,
      is_huge_file: file.size >= 10 * 1024 * 1024,
      is_binary: false,
    };
  }
  return null;
}

export async function readFileByPath(path: string, forceText = false): Promise<FileReadResult> {
  const res = forceText
    ? await commands.readFileTextForce(path, true)
    : await commands.readFileText(path);
  if (res.status === 'error') {
    throw new Error(res.error.message);
  }
  return res.data;
}

export function revealMainWindowAfterPaint(): void {
  if (!isTauriRuntime() || typeof window === 'undefined') return;
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      void getCurrentWindow().show().catch(() => {});
    });
  });
}

export async function saveFileDocument(params: {
  path: string | null;
  suggestedName: string;
  content: string;
  encoding: FileEncoding;
  eol: LineEnding;
  forceSaveAs?: boolean;
}): Promise<{ path: string; title: string; bytesWritten: number } | null> {
  let targetPath = params.path;
  if (isTauriRuntime()) {
    if (!targetPath || params.forceSaveAs) {
      const e2e = await resolveE2eDialog('save_file');
      const chosen = e2e.handled
        ? e2e.path
        : await saveDialog({ defaultPath: targetPath ?? params.suggestedName });
      if (!chosen) return null;
      targetPath = chosen;
    }
    const res = await commands.writeFileText(targetPath, params.content, params.encoding, params.eol);
    if (res.status === 'error') {
      throw new Error(res.error.message);
    }
    return {
      path: targetPath,
      title: extractFileName(targetPath),
      bytesWritten: res.data,
    };
  }

  // Web preview fallback
  const fallbackPath = targetPath ?? params.suggestedName;
  const blob = new Blob([params.content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = extractFileName(fallbackPath);
  link.click();
  URL.revokeObjectURL(url);
  return {
    path: fallbackPath,
    title: extractFileName(fallbackPath),
    bytesWritten: blob.size,
  };
}

export async function computeHashDigest(algorithm: HashAlgorithm, text: string): Promise<string> {
  if (isTauriRuntime()) {
    const res = await commands.hashText(algorithm, text);
    if (res.status === 'error') throw new Error(res.error.message);
    return res.data;
  }

  const data = new TextEncoder().encode(text);
  if (algorithm === 'sha256' && typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  if (algorithm === 'sha1' && typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-1', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic preview fallback when running outside Tauri without SubtleCrypto MD5
  let h = 2166136261;
  for (const byte of data) {
    h ^= byte;
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// [OPTIMASI-#1] Escape HTML special characters in both exported title and body to prevent XSS.
function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeFilename(raw: string): string {
  return raw.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'document';
}

export async function exportDocumentAsHtml(title: string, content: string): Promise<void> {
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(content);
  const safeFile = sanitizeFilename(title);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${safeTitle}</title><style>body{margin:32px;background:#0F1115;color:#E6E8EB;font:13px/1.6 'JetBrains Mono',monospace;white-space:pre-wrap;}</style></head><body>${safeBody}</body></html>`;
  if (isTauriRuntime()) {
    const e2e = await resolveE2eDialog('export_html');
    const chosen = e2e.handled
      ? e2e.path
      : await saveDialog({ defaultPath: `${safeFile}.html` });
    if (!chosen) return;
    const res = await commands.exportHtmlDocument(chosen, html);
    if (res.status === 'error') throw new Error(res.error.message);
    return;
  }
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeFile}.html`;
  link.click();
  URL.revokeObjectURL(url);
}

export async function minimizeAppWindow(): Promise<void> {
  if (isTauriRuntime()) await getCurrentWindow().minimize();
}

export async function startDraggingAppWindow(): Promise<void> {
  if (isTauriRuntime()) await getCurrentWindow().startDragging();
}

export async function toggleMaximizeAppWindow(): Promise<void> {
  if (isTauriRuntime()) await getCurrentWindow().toggleMaximize();
}

export async function closeAppWindow(): Promise<void> {
  if (isTauriRuntime()) await getCurrentWindow().close();
}

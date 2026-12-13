import { z } from 'zod';
import { parsePluginManifest, type PluginManifest } from './pluginManifest';

// [OPTIMASI-#3] Zod schema validating responses emitted back from untrusted Web Workers.
const WorkerResultSchema = z.union([
  z.object({
    ok: z.literal(true),
    toastTitle: z.string(),
    toastDescription: z.string().optional(),
    replacementText: z.string().optional(),
  }),
  z.object({
    ok: z.literal(false),
    error: z.string(),
  }),
]);

export interface PluginExecutionResult {
  ok: true;
  toastTitle: string;
  toastDescription?: string;
  replacementText?: string;
}

export interface PluginExecutionError {
  ok: false;
  error: string;
}

export const BUILTIN_PLUGINS: readonly PluginManifest[] = [
  {
    id: 'flint.word-stats',
    name: 'Word Count & Reading Time',
    version: '1.0.0',
    description: 'Counts words, characters, lines, and estimated reading time in an isolated worker.',
    permissions: ['editor:read', 'ui:toast'],
    commands: [{ id: 'countWords', title: 'Plugin: Word Count & Reading Time' }],
    workerSource: `
      function handle(commandId, text) {
        if (commandId === 'countWords') {
          const words = text.trim() ? text.trim().split(/\\s+/).length : 0;
          const lines = text.length ? text.split('\\n').length : 0;
          const mins = Math.max(1, Math.ceil(words / 200));
          return {
            toastTitle: 'Document Statistics',
            toastDescription: words + ' words · ' + lines + ' lines · ~' + mins + ' min read'
          };
        }
        return { error: 'Unknown plugin command: ' + commandId };
      }
    `,
  },
  {
    id: 'flint.reverse-lines',
    name: 'Line Reverser',
    version: '1.0.0',
    description: 'Reverses line ordering cleanly inside a sandboxed Web Worker.',
    permissions: ['editor:read', 'editor:replace', 'ui:toast'],
    commands: [{ id: 'reverseLines', title: 'Plugin: Reverse Lines in Selection' }],
    workerSource: `
      function handle(commandId, text) {
        if (commandId === 'reverseLines') {
          const lines = text.split('\\n').reverse().join('\\n');
          return {
            toastTitle: 'Lines Reversed',
            toastDescription: 'Updated via sandboxed worker',
            replacementText: lines
          };
        }
        return { error: 'Unknown plugin command: ' + commandId };
      }
    `,
  },
];

function runBuiltInFallback(
  pluginId: string,
  commandId: string,
  text: string,
): PluginExecutionResult | PluginExecutionError {
  if (pluginId === 'flint.word-stats' && commandId === 'countWords') {
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const lines = text.length ? text.split('\n').length : 0;
    const mins = Math.max(1, Math.ceil(words / 200));
    return {
      ok: true,
      toastTitle: 'Document Statistics',
      toastDescription: `${words} words · ${lines} lines · ~${mins} min read`,
    };
  }
  if (pluginId === 'flint.reverse-lines' && commandId === 'reverseLines') {
    return {
      ok: true,
      toastTitle: 'Lines Reversed',
      toastDescription: 'Updated via sandboxed worker',
      replacementText: text.split('\n').reverse().join('\n'),
    };
  }
  return { ok: false, error: `Command ${commandId} not found in ${pluginId}` };
}

/** Runs a Zod-validated plugin manifest inside a sandboxed Web Worker (network APIs shadowed). */
export async function executeExtensionWorker(
  manifest: unknown,
  commandId: string,
  text: string,
  pluginsEnabled = true,
): Promise<PluginExecutionResult | PluginExecutionError> {
  if (!pluginsEnabled) {
    return { ok: false, error: 'Plugins are disabled in Settings.' };
  }
  const validated = parsePluginManifest(manifest);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  if (typeof Worker === 'undefined' || typeof URL.createObjectURL !== 'function') {
    const builtin = runBuiltInFallback(validated.data.id, commandId, text);
    return builtin.ok
      ? builtin
      : { ok: false, error: builtin.error || 'Web Worker sandbox unavailable in this runtime' };
  }

  const sandboxScript = `
    'use strict';
    // [AUDIT-FIX-P0] Lock down network, storage, worker, and channel APIs directly on globalThis/self.
    for (const api of [
      'fetch',
      'XMLHttpRequest',
      'WebSocket',
      'importScripts',
      'indexedDB',
      'caches',
      'BroadcastChannel',
      'EventSource',
      'Worker',
      'SharedWorker',
    ]) {
      try {
        Object.defineProperty(globalThis, api, {
          value: undefined,
          writable: false,
          configurable: false,
        });
      } catch {
        try { globalThis[api] = undefined; } catch {}
      }
    }
    const fetch = undefined;
    const XMLHttpRequest = undefined;
    const WebSocket = undefined;
    const importScripts = undefined;
    const indexedDB = undefined;
    const caches = undefined;
    const BroadcastChannel = undefined;
    const EventSource = undefined;
    ${validated.data.workerSource}
    self.onmessage = function (ev) {
      try {
        const res = handle(ev.data.commandId, ev.data.text);
        self.postMessage({ ok: !res.error, ...res });
      } catch (err) {
        self.postMessage({ ok: false, error: String(err) });
      }
    };
  `;

  const blob = new Blob([sandboxScript], { type: 'application/javascript' });
  const blobUrl = URL.createObjectURL(blob);

  return await new Promise((resolve) => {
    let settled = false;
    const worker = new Worker(blobUrl);
    const cleanup = () => {
      worker.terminate();
      URL.revokeObjectURL(blobUrl);
    };

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve({ ok: false, error: 'Plugin worker timed out (1500ms)' });
      }
    }, 1500);

    worker.onmessage = (ev) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      const parsed = WorkerResultSchema.safeParse(ev.data);
      if (!parsed.success) {
        resolve({ ok: false, error: 'Malformed response from plugin worker' });
        return;
      }
      const payload = parsed.data;
      if (payload.ok && !validated.data.permissions.includes('editor:replace')) {
        delete (payload as Partial<PluginExecutionResult>).replacementText;
      }
      resolve(payload);
    };

    worker.onerror = (err) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve({ ok: false, error: err.message || 'Worker runtime error' });
    };

    worker.postMessage({ commandId, text });
  });
}

/** Runs a built-in or custom plugin inside the Web Worker sandbox by id or manifest. */
export async function executePluginCommand(
  pluginId: string,
  commandId: string,
  text: string,
  pluginsEnabled = true,
  customManifest?: PluginManifest,
): Promise<PluginExecutionResult | PluginExecutionError> {
  if (!pluginsEnabled) {
    return { ok: false, error: 'Plugins are disabled in Settings.' };
  }
  const raw = customManifest ?? BUILTIN_PLUGINS.find((p) => p.id === pluginId);
  if (!raw) {
    return { ok: false, error: `Plugin not installed: ${pluginId}` };
  }
  return executeExtensionWorker(raw, commandId, text, pluginsEnabled);
}

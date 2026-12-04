import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { commands, type TerminalDataEvent } from './bindings';
import { isTauriRuntime } from './fileService';

export interface PtyHandle {
  sessionId: string;
  write: (data: string) => Promise<void>;
  resize: (cols: number, rows: number) => Promise<void>;
  kill: () => Promise<void>;
}

/** Spawns a native portable-pty shell in Tauri or an interactive local shell echo in web preview. */
export async function spawnTerminalSession(params: {
  shell?: string;
  cwd?: string | null;
  cols: number;
  rows: number;
  onData: (chunk: string) => void;
  onExit: () => void;
}): Promise<PtyHandle> {
  if (isTauriRuntime()) {
    const spawnRes = await commands.terminalSpawn(
      params.shell ?? null,
      params.cwd ?? null,
      params.cols,
      params.rows,
    );
    if (spawnRes.status === 'error') {
      throw new Error(spawnRes.error.message);
    }
    const sessionId = spawnRes.data;
    const unlistenData: UnlistenFn = await listen<TerminalDataEvent>('terminal:data', (ev) => {
      if (ev.payload.session_id === sessionId) params.onData(ev.payload.data);
    });
    const unlistenExit: UnlistenFn = await listen<{ session_id: string }>('terminal:exit', (ev) => {
      if (ev.payload.session_id === sessionId) params.onExit();
    });

    return {
      sessionId,
      write: async (data) => {
        await commands.terminalWrite(sessionId, data);
      },
      resize: async (cols, rows) => {
        await commands.terminalResize(sessionId, cols, rows);
      },
      kill: async () => {
        unlistenData();
        unlistenExit();
        await commands.terminalKill(sessionId);
      },
    };
  }

  // Interactive web preview fallback when running outside Tauri desktop host
  const sessionId = 'web-pty-1';
  let lineBuffer = '';
  const cwdLabel = params.cwd || 'notepadpeak';
  const prompt = `\r\n\x1b[34m${cwdLabel}\x1b[0m $ `;
  params.onData(`NotepadPeak Terminal (Web Preview · Run 'pnpm tauri dev' for native PTY)${prompt}`);

  return {
    sessionId,
    write: async (data) => {
      for (const ch of data) {
        if (ch === '\r') {
          const cmd = lineBuffer.trim();
          lineBuffer = '';
          if (cmd === 'clear') {
            params.onData('\x1b[2J\x1b[H' + prompt);
          } else if (cmd === 'pwd') {
            params.onData(`\r\n/${cwdLabel}${prompt}`);
          } else if (cmd === 'help') {
            params.onData(`\r\nAvailable preview commands: help, pwd, clear, echo <text>${prompt}`);
          } else if (cmd.startsWith('echo ')) {
            params.onData(`\r\n${cmd.slice(5)}${prompt}`);
          } else if (cmd.length > 0) {
            params.onData(`\r\nexecuted: ${cmd}${prompt}`);
          } else {
            params.onData(prompt);
          }
        } else if (ch === '\x7f') {
          if (lineBuffer.length > 0) {
            lineBuffer = lineBuffer.slice(0, -1);
            params.onData('\b \b');
          }
        } else {
          lineBuffer += ch;
          params.onData(ch);
        }
      }
    },
    resize: async () => {},
    kill: async () => {},
  };
}

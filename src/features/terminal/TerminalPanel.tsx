import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebglAddon } from '@xterm/addon-webgl';
import '@xterm/xterm/css/xterm.css';
import { spawnTerminalSession, type PtyHandle } from '../../core/ipc/terminalService';
import { useTheme } from '../../themes';
import { Badge, IconButton } from '../../ui';
import styles from './TerminalPanel.module.css';

export interface TerminalPanelProps {
  shell?: string;
  cwd?: string | null;
  fontSize?: number;
  onClose: () => void;
}

/** Integrated PTY terminal panel powered by @xterm/xterm + @xterm/addon-fit + @xterm/addon-webgl. */
export function TerminalPanel({ shell, cwd, fontSize = 13, onClose }: TerminalPanelProps) {
  const { resolvedTheme, accent } = useTheme();
  const hostRef = useRef<HTMLDivElement>(null);
  const ptyRef = useRef<PtyHandle | null>(null);
  const [exited, setExited] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let term: Terminal | null = null;
    let fit: FitAddon | null = null;
    let disposed = false;

    try {
      term = new Terminal({
        fontFamily: 'JetBrains Mono, monospace',
        fontSize,
        cursorBlink: true,
        theme: {
          background: resolvedTheme === 'light' ? '#FAFAFB' : resolvedTheme === 'amoled' ? '#000000' : '#0F1115',
          foreground: resolvedTheme === 'light' ? '#1B1F27' : '#E6E8EB',
          cursor: accent,
        },
      });
      fit = new FitAddon();
      term.loadAddon(fit);
      term.open(host);
      try {
        term.loadAddon(new WebglAddon());
      } catch {
        // Software / headless renderers fallback cleanly to DOM renderer
      }
      fit.fit();

      const cols = term.cols || 80;
      const rows = term.rows || 14;
      void spawnTerminalSession({
        shell,
        cwd,
        cols,
        rows,
        onData: (chunk) => term?.write(chunk),
        onExit: () => setExited(true),
      }).then((handle) => {
        if (disposed) {
          void handle.kill();
          return;
        }
        ptyRef.current = handle;
      });

      term.onData((data) => {
        void ptyRef.current?.write(data);
      });

      const ro = typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            try {
              fit?.fit();
              if (term) {
                void ptyRef.current?.resize(term.cols, term.rows);
              }
            } catch {
              // Ignore resize during unmount
            }
          })
        : null;
      ro?.observe(host);

      return () => {
        disposed = true;
        ro?.disconnect();
        void ptyRef.current?.kill();
        ptyRef.current = null;
        term?.dispose();
      };
    } catch {
      // Fallback for jsdom unit tests where HTMLCanvasElement context is unimplemented
      return () => {
        disposed = true;
      };
    }
  }, [shell, cwd, fontSize, resolvedTheme, accent]);

  return (
    <section className={styles.wrapper} aria-label="Integrated terminal">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <Badge tone="accent">TERMINAL</Badge>
          <span>{shell || 'powershell.exe'}</span>
          {exited ? <Badge tone="danger">Exited</Badge> : null}
        </div>
        <IconButton icon="close" size="sm" label="Close terminal" onPress={onClose} />
      </div>
      <div ref={hostRef} className={styles.xtermHost} data-testid="terminal-host" />
    </section>
  );
}

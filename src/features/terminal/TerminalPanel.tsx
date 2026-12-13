import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebglAddon } from '@xterm/addon-webgl';
import '@xterm/xterm/css/xterm.css';
import { spawnTerminalSession, type PtyHandle } from '../../core/ipc/terminalService';
import { useTheme } from '../../themes';
import { Badge, Button, Icon, IconButton } from '../../ui';
import styles from './TerminalPanel.module.css';

export interface TerminalPanelProps {
  shell?: string;
  cwd?: string | null;
  fontSize?: number;
  onSwitchShell?: (shell: string) => void;
  onClose: () => void;
}

type TerminalStatus = 'connecting' | 'connected' | 'exited' | 'error';

/** Integrated PTY terminal panel powered by @xterm/xterm + @xterm/addon-fit + @xterm/addon-webgl. */
export function TerminalPanel({
  shell,
  cwd,
  fontSize = 13,
  onSwitchShell,
  onClose,
}: TerminalPanelProps) {
  const { resolvedTheme, accent } = useTheme();
  const hostRef = useRef<HTMLDivElement>(null);
  const ptyRef = useRef<PtyHandle | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const initialThemeRef = useRef({ resolvedTheme, accent, fontSize });
  initialThemeRef.current = { resolvedTheme, accent, fontSize };
  const [activeShell, setActiveShell] = useState(shell || 'powershell.exe');
  const [status, setStatus] = useState<TerminalStatus>('connecting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    setActiveShell(shell || 'powershell.exe');
  }, [shell]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let term: Terminal | null = null;
    let fit: FitAddon | null = null;
    let disposed = false;

    setStatus('connecting');
    setErrorMsg(null);

    try {
      const initStyle = initialThemeRef.current;
      term = new Terminal({
        fontFamily: 'IBM Plex Mono, JetBrains Mono, monospace',
        fontSize: initStyle.fontSize,
        cursorBlink: true,
        theme: {
          background:
            initStyle.resolvedTheme === 'light'
              ? '#FBFBFB'
              : initStyle.resolvedTheme === 'amoled'
                ? '#000000'
                : '#18181B',
          foreground: initStyle.resolvedTheme === 'light' ? '#171717' : '#EDEDED',
          cursor: initStyle.accent,
        },
      });
      fit = new FitAddon();
      term.loadAddon(fit);
      term.open(host);
      termRef.current = term;
      fitRef.current = fit;
      try {
        const webgl = new WebglAddon();
        webgl.onContextLoss(() => {
          try {
            webgl.dispose();
          } catch {
            // Ignore disposal error on lost GPU context
          }
        });
        term.loadAddon(webgl);
      } catch {
        // Software / headless renderers fallback cleanly to DOM renderer
      }
      fit.fit();

      const cols = term.cols || 80;
      const rows = term.rows || 14;
      void spawnTerminalSession({
        shell: activeShell,
        cwd,
        cols,
        rows,
        onData: (chunk) => term?.write(chunk),
        onExit: () => {
          if (!disposed) setStatus('exited');
        },
      })
        .then((handle) => {
          if (disposed) {
            void handle.kill();
            return;
          }
          ptyRef.current = handle;
          setStatus('connected');
          setErrorMsg(null);
        })
        .catch((err) => {
          if (disposed) return;
          const msg = err instanceof Error ? err.message : String(err);
          setStatus('error');
          setErrorMsg(msg || 'Failed to spawn shell PTY process.');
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
        termRef.current = null;
        fitRef.current = null;
        term?.dispose();
      };
    } catch (err) {
      // Fallback for jsdom unit tests where HTMLCanvasElement context is unimplemented
      if (!disposed) {
        setStatus('error');
        setErrorMsg(err instanceof Error ? err.message : 'Terminal renderer unavailable');
      }
      return () => {
        disposed = true;
      };
    }
  }, [activeShell, cwd, retryNonce]);

  // Update terminal theme and font size live without killing the running PTY shell
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    term.options.fontSize = fontSize;
    term.options.theme = {
      background: resolvedTheme === 'light' ? '#FBFBFB' : resolvedTheme === 'amoled' ? '#000000' : '#18181B',
      foreground: resolvedTheme === 'light' ? '#171717' : '#EDEDED',
      cursor: accent,
    };
    try {
      fitRef.current?.fit();
      void ptyRef.current?.resize(term.cols, term.rows);
    } catch {
      // Ignore resize error when panel is hidden
    }
  }, [resolvedTheme, accent, fontSize]);

  const handleReconnect = () => {
    setRetryNonce((n) => n + 1);
  };

  const handleSwitchToCmd = () => {
    setActiveShell('cmd.exe');
    onSwitchShell?.('cmd.exe');
    setRetryNonce((n) => n + 1);
  };

  return (
    <section className={styles.wrapper} aria-label="Integrated terminal">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <Badge tone="accent">Terminal</Badge>
          <span>{activeShell}</span>
          {status === 'error' ? <Badge tone="danger">Disconnected</Badge> : null}
          {status === 'exited' ? <Badge tone="danger">Exited</Badge> : null}
          {status === 'connecting' ? <Badge>Connecting…</Badge> : null}
        </div>
        <div className={styles.headerActions}>
          <IconButton icon="refresh" size="sm" label="Restart terminal" onPress={handleReconnect} />
          <IconButton icon="close" size="sm" label="Close terminal" onPress={onClose} />
        </div>
      </div>

      {status === 'error' || status === 'exited' ? (
        <div className={styles.diagnosticBanner} role="alert">
          <div className={styles.diagnosticText}>
            <Icon name="alert" size={16} />
            <div>
              <div className={styles.diagnosticTitle}>
                {status === 'error' ? 'Terminal session disconnected' : 'Shell process exited'}
              </div>
              <div className={styles.diagnosticDesc}>
                {errorMsg || `The shell (${activeShell}) closed or failed to attach to Windows ConPTY.`}
              </div>
            </div>
          </div>
          <div className={styles.diagnosticActions}>
            <Button size="sm" variant="primary" leftIcon="refresh" onPress={handleReconnect}>
              Reconnect
            </Button>
            {activeShell.toLowerCase() !== 'cmd.exe' ? (
              <Button size="sm" onPress={handleSwitchToCmd}>
                Switch to cmd.exe
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div ref={hostRef} className={styles.xtermHost} data-testid="terminal-host" />
    </section>
  );
}

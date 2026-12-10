import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as terminalService from '../../core/ipc/terminalService';
import { ThemeProvider } from '../../themes';
import { TerminalPanel } from './TerminalPanel';

describe('TerminalPanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('mounts terminal panel header, zero user native buttons, and closes cleanly', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    const { container } = render(
      <ThemeProvider>
        <TerminalPanel cwd="flint" onClose={onClose} />
      </ThemeProvider>,
    );

    expect(container.querySelector('button, input, select')).toBeNull();
    expect(screen.getByRole('region', { name: 'Integrated terminal' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close terminal' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows diagnostic error banner and Reconnect / Switch to cmd.exe actions when PTY spawn fails', async () => {
    const user = userEvent.setup();
    const spawnSpy = vi
      .spyOn(terminalService, 'spawnTerminalSession')
      .mockRejectedValueOnce(new Error('ConPTY unavailable: Access denied'))
      .mockResolvedValueOnce({
        sessionId: 'term-2',
        write: vi.fn(async () => {}),
        resize: vi.fn(async () => {}),
        kill: vi.fn(async () => {}),
      });

    const { container } = render(
      <ThemeProvider>
        <TerminalPanel shell="powershell.exe" cwd="flint" onClose={vi.fn()} />
      </ThemeProvider>,
    );

    expect(await screen.findByText(/ConPTY unavailable: Access denied/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reconnect/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Switch to cmd\.exe/i })).toBeInTheDocument();
    expect(container.querySelector('button, input, select')).toBeNull();

    await user.click(screen.getByRole('button', { name: /Reconnect/i }));
    await waitFor(() => expect(spawnSpy).toHaveBeenCalledTimes(2));
  });
});

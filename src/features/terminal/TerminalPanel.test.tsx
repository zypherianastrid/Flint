import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '../../themes';
import { TerminalPanel } from './TerminalPanel';

describe('TerminalPanel', () => {
  it('mounts terminal panel header, zero user native buttons, and closes cleanly', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    const { container } = render(
      <ThemeProvider>
        <TerminalPanel cwd="notepadpeak" onClose={onClose} />
      </ThemeProvider>,
    );

    expect(container.querySelector('button, input, select')).toBeNull();
    expect(screen.getByRole('region', { name: 'Integrated terminal' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close terminal' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

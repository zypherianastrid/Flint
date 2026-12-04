import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '../../themes';
import { HexViewer } from './HexViewer';

describe('HexViewer', () => {
  it('renders virtualized 16-byte hex rows and ASCII column with zero native interactive elements', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const bytes = Array.from(new TextEncoder().encode('NotepadPeak HEX!'));

    const { container } = render(
      <ThemeProvider>
        <HexViewer title="sample.bin" bytes={bytes} totalBytes={bytes.length} onClose={onClose} />
      </ThemeProvider>,
    );

    expect(container.querySelector('button, input, select, textarea')).toBeNull();
    expect(screen.getByText('00000000')).toBeInTheDocument();
    expect(screen.getByText(/NotepadPeak HEX!/)).toBeInTheDocument();
    expect(screen.getByText('4E')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close hex viewer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

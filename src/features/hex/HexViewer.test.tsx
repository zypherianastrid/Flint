import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '../../themes';
import { HexViewer } from './HexViewer';

describe('HexViewer', () => {
  it('renders virtualized 16-byte hex rows and ASCII column with zero native interactive elements', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const bytes = [0x46, 0x6c, 0x69, 0x6e, 0x74, 0x20, 0x48, 0x45, 0x58, 0x21, 0x00, 0x00];

    const { container } = render(
      <ThemeProvider>
        <HexViewer title="sample.bin" bytes={bytes} totalBytes={bytes.length} onClose={onClose} />
      </ThemeProvider>,
    );

    expect(container.querySelector('button, input, select, textarea')).toBeNull();
    expect(screen.getByText('00000000')).toBeInTheDocument();
    expect(screen.getByText(/Flint HEX!/)).toBeInTheDocument();
    expect(screen.getByText('46')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-null-byte="true"]').length).toBe(2);

    // Data Inspector sidebar decodes offset 0 ('F' = 70 / 0x46) and switches endianness
    const inspector = screen.getByRole('complementary', { name: 'Data inspector' });
    expect(inspector).toHaveTextContent('70');
    expect(inspector).toHaveTextContent('01000110');
    await user.click(screen.getByRole('radio', { name: 'Big Endian' }));
    expect(screen.getByRole('radio', { name: 'Big Endian' })).toHaveAttribute('aria-checked', 'true');

    await user.click(screen.getByRole('button', { name: 'Close hex viewer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

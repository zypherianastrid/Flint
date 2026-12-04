import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '../../themes';
import { MarkdownPreview } from './MarkdownPreview';

describe('MarkdownPreview', () => {
  it('renders GFM markdown including task lists without emitting native input/checkbox elements', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    const { container } = render(
      <ThemeProvider>
        <MarkdownPreview
          title="README.md"
          content={'# NotepadPeak\n\n- [x] Phase 6\n- [ ] Ship\n\n| Key | Val |\n| --- | --- |\n| a | 1 |\n'}
          onClose={onClose}
        />
      </ThemeProvider>,
    );

    expect(container.querySelector('button, input, select, textarea')).toBeNull();
    expect(screen.getByRole('heading', { name: 'NotepadPeak' })).toBeInTheDocument();
    expect(screen.getByText('Phase 6')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close preview' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '../../themes';
import { DiffViewer } from './DiffViewer';

describe('DiffViewer', () => {
  it('renders side-by-side diff, switches to inline mode, and emits zero native form/button elements', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    const { container } = render(
      <ThemeProvider defaultTheme="dark">
        <DiffViewer
          leftLabel="search.ts"
          rightLabel="search.ts (disk)"
          leftText={'const hits = [];\nawait invoke("search_start", { query });\nreturn hits;\n'}
          rightText={
            'const hits: SearchHit[] = [];\nawait invoke("search_start", { query, regex: true });\nawait invoke("search_cancel_previous");\nreturn hits;\n'
          }
          onClose={onClose}
        />
      </ThemeProvider>,
    );

    expect(container.querySelector('button, input, select, textarea')).toBeNull();
    expect(screen.getByText('search.ts')).toBeInTheDocument();
    expect(screen.getByText('search.ts (disk)')).toBeInTheDocument();
    expect(screen.getByText(/change/i)).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Inline' }));
    expect(container.querySelector('button, input, select, textarea')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Close diff view' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

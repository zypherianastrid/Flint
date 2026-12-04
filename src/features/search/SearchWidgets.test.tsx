import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FindWidget } from './FindWidget';
import { SearchResultsPanel } from './SearchResultsPanel';
import { ThemeProvider } from '../../themes';
import { useSearchStore } from '../../stores/searchStore';

describe('FindWidget & SearchResultsPanel', () => {
  it('toggles Aa, .*, \\b, Replace row, and navigates matches without native inputs/buttons', async () => {
    const user = userEvent.setup();
    const onNext = vi.fn();
    const onPrev = vi.fn();
    const onReplace = vi.fn();
    const onReplaceAll = vi.fn();
    const onClose = vi.fn();

    useSearchStore.getState().reset();
    useSearchStore.getState().setQuery('query');

    const { container } = render(
      <ThemeProvider defaultTheme="dark">
        <FindWidget
          isOpen={true}
          matchCount={2}
          activeIndex={0}
          onNext={onNext}
          onPrev={onPrev}
          onReplace={onReplace}
          onReplaceAll={onReplaceAll}
          onClose={onClose}
        />
      </ThemeProvider>,
    );

    expect(container.querySelector('input, button, select')).toBeNull();
    expect(screen.getByText('1 of 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Match case/ }));
    expect(useSearchStore.getState().matchCase).toBe(true);

    // Accessible name must include visible chip glyph (without parens, which WCAG/axe strips)
    const wholeWordBtn = screen.getByRole('button', { name: 'Whole word: \\b' });
    expect(wholeWordBtn.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Extended escapes: \\n' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Multiline: ML' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Use regex/ }));
    expect(useSearchStore.getState().regex).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Next match' }));
    expect(onNext).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Toggle replace' }));
    expect(screen.getByRole('button', { name: 'Preserve case: ab' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Replace All' }));
    expect(onReplaceAll).toHaveBeenCalledTimes(1);
  });

  it('renders grouped streaming results and jumps on hit click', async () => {
    const user = userEvent.setup();
    const onJumpToHit = vi.fn();
    const onRunSearch = vi.fn();
    const onRunReplaceAll = vi.fn();
    const onCancel = vi.fn();
    const onClose = vi.fn();

    useSearchStore.getState().reset();
    useSearchStore.getState().startStream('s1', 'query');
    useSearchStore.getState().appendHits([
      {
        search_id: 's1',
        file_path: 'src/features/search.ts',
        display_name: 'src/features/search.ts',
        line: 11,
        column: 36,
        match_len: 5,
        line_text: 'export function highlight(line: string, query: string) {',
        match_text: 'query',
      },
    ]);
    useSearchStore.getState().finishStream({
      search_id: 's1',
      total_matches: 1,
      files_matched: 1,
      files_scanned: 1,
      elapsed_ms: 8,
      cancelled: false,
    });

    const { container } = render(
      <ThemeProvider defaultTheme="dark">
        <SearchResultsPanel
          onRunSearch={onRunSearch}
          onRunReplaceAll={onRunReplaceAll}
          onCancel={onCancel}
          onJumpToHit={onJumpToHit}
          onClose={onClose}
        />
      </ThemeProvider>,
    );

    expect(container.querySelector('input, button, select')).toBeNull();
    expect(screen.getByText(/src\/features\/search\.ts/i)).toBeInTheDocument();
    await user.click(screen.getByText(/export function highlight/i));
    expect(onJumpToHit).toHaveBeenCalledWith('src/features/search.ts', 11, 36, 5);
  });

  it('supports keyboard ArrowRight/Enter tab switching and shows EmptyState when no search hits exist', async () => {
    const user = userEvent.setup();
    useSearchStore.getState().reset();
    render(
      <ThemeProvider defaultTheme="dark">
        <SearchResultsPanel
          onRunSearch={vi.fn()}
          onRunReplaceAll={vi.fn()}
          onCancel={vi.fn()}
          onJumpToHit={vi.fn()}
          onClose={vi.fn()}
        />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('empty-state')).toBeInTheDocument();
    const resultsTab = screen.getByRole('tab', { name: /Search Results/i });
    const findInFilesTab = screen.getByRole('tab', { name: /Find in Files/i });
    expect(resultsTab).toHaveAttribute('aria-controls');
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();

    resultsTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(findInFilesTab);
    expect(findInFilesTab).toHaveAttribute('aria-selected', 'true');

    const tablist = screen.getByRole('tablist');
    expect(tablist.querySelectorAll('[role="button"]').length).toBe(0);
  });
});

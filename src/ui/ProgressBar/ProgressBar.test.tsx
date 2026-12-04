import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProgressBar } from './ProgressBar';
import { StatusBar } from '../StatusBar/StatusBar';

describe('ProgressBar & StatusBar', () => {
  it('renders ProgressBar with ARIA progressbar semantics and no native <progress>', () => {
    const { container } = render(<ProgressBar value={65} maxValue={100} label="Indexing workspace" />);
    expect(container.querySelector('progress')).toBeNull();
    const bar = screen.getByRole('progressbar', { name: 'Indexing workspace' });
    expect(bar).toHaveAttribute('aria-valuenow', '65');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
  });

  it('renders indeterminate ProgressBar without aria-valuenow', () => {
    render(<ProgressBar isIndeterminate label="Searching" />);
    const bar = screen.getByRole('progressbar', { name: 'Searching' });
    expect(bar).not.toHaveAttribute('aria-valuenow');
  });

  it('renders StatusBar left and right slots cleanly', () => {
    render(<StatusBar left={<span>main · Saved</span>} right={<span>Ln 12, Col 24 · UTF-8</span>} />);
    expect(screen.getByText('main · Saved')).toBeInTheDocument();
    expect(screen.getByText('Ln 12, Col 24 · UTF-8')).toBeInTheDocument();
  });
});

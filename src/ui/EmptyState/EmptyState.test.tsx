import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EmptyState } from './EmptyState';
import { Button } from '../Button/Button';

describe('EmptyState', () => {
  it('renders title, description, and optional action with zero native form tags', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const { container } = render(
      <EmptyState
        icon="search"
        title="No matches found"
        description="Try another keyword or adjust scope filters."
        action={<Button onPress={onAction}>Clear query</Button>}
      />,
    );

    expect(container.querySelector('button, input, select')).toBeNull();
    expect(screen.getByText('No matches found')).toBeInTheDocument();
    expect(screen.getByText('Try another keyword or adjust scope filters.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear query' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

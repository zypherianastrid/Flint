import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from './Button';
import { IconButton } from '../IconButton/IconButton';
import { Kbd } from '../Kbd/Kbd';

describe('Button & IconButton', () => {
  it('renders Button with role="button" without any native <button> element and activates on click and keyboard', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    const { container } = render(
      <Button variant="primary" onPress={onPress} rightSlot={<Kbd>Ctrl N</Kbd>}>
        New File
      </Button>,
    );

    expect(container.querySelector('button')).toBeNull();
    const btn = screen.getByRole('button', { name: /New File/i });
    expect(btn.tagName).toBe('DIV');

    await user.click(btn);
    expect(onPress).toHaveBeenCalledTimes(1);

    btn.focus();
    await user.keyboard('{Enter}');
    expect(onPress).toHaveBeenCalledTimes(2);

    await user.keyboard(' ');
    expect(onPress).toHaveBeenCalledTimes(3);
  });

  it('prevents activation and sets aria-disabled when disabled', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(
      <Button isDisabled onPress={onPress}>
        Save
      </Button>,
    );

    const btn = screen.getByRole('button', { name: 'Save' });
    expect(btn).toHaveAttribute('aria-disabled', 'true');
    await user.click(btn);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('renders IconButton without native <button> or title attribute and reflects active toggle', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    const { container } = render(
      <IconButton icon="search" label="Find in files" isActive onPress={onPress} />,
    );

    expect(container.querySelector('button')).toBeNull();
    const btn = screen.getByRole('button', { name: 'Find in files' });
    expect(btn).not.toHaveAttribute('title');
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    await user.click(btn);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('shows spinner, sets aria-busy/aria-disabled, and blocks clicks when isLoading is true', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(
      <Button variant="primary" isLoading onPress={onPress}>
        Saving
      </Button>,
    );

    const btn = screen.getByRole('button', { name: /Saving/i });
    expect(btn).toHaveAttribute('aria-busy', 'true');
    expect(btn).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('status')).toBeInTheDocument();
    await user.click(btn);
    expect(onPress).not.toHaveBeenCalled();
  });
});

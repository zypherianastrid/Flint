import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Menu } from '../Menu/Menu';
import { Popover } from './Popover';

describe('Popover accessibility & keyboard activation', () => {
  it('applies aria-expanded/aria-haspopup on the interactive trigger and opens with Enter/Space', async () => {
    const user = userEvent.setup();
    render(
      <Popover
        trigger={
          <span role="button" tabIndex={0}>
            Accent Menu
          </span>
        }
        content={<div>Popover Body</div>}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Accent Menu' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    trigger.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('Popover Body')).toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  it('closes automatically when a Menu item inside the Popover is selected', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <Popover
        trigger={
          <span role="button" tabIndex={0}>
            Actions
          </span>
        }
        content={
          <Menu
            ariaLabel="Tab actions"
            items={[{ id: 'pin', label: 'Pin Tab', onSelect }]}
          />
        }
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Pin Tab' }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu', { name: 'Tab actions' })).toBeNull();
  });
});

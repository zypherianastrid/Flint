import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CommandPalette, type CommandPaletteItem } from './CommandPalette';
import { MenuBar } from '../MenuBar/MenuBar';

describe('CommandPalette & MenuBar', () => {
  it('filters commands and triggers selected item without any native <input> or <button>', async () => {
    const user = userEvent.setup();
    const onRun = vi.fn();
    const onClose = vi.fn();
    const items: CommandPaletteItem[] = [
      {
        id: 'sort-asc',
        title: 'Sort Lines Ascending',
        group: 'LINE OPERATIONS',
        shortcut: 'F9',
        onSelect: () => onRun('sort-asc'),
      },
      {
        id: 'remove-dups',
        title: 'Remove Duplicate Lines',
        group: 'TEXT TOOLS',
        shortcut: 'Ctrl Alt D',
        onSelect: () => onRun('remove-dups'),
      },
    ];

    render(<CommandPalette isOpen={true} onClose={onClose} items={items} />);

    expect(document.querySelector('input, button, dialog')).toBeNull();
    const dialog = await screen.findByRole('dialog', { name: 'Command Palette' });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole('listbox').parentElement).toHaveAttribute('tabindex', '0');

    const searchBox = screen.getByRole('textbox', { name: 'Command query' });
    await user.type(searchBox, 'Sort');
    const row = await screen.findByText('Sort Lines Ascending');
    await user.click(row);
    expect(onRun).toHaveBeenCalledWith('sort-asc');
  });

  it('opens MenuBar dropdown menu and activates command item', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <MenuBar
        menus={[
          {
            id: 'file',
            label: 'File',
            items: [
              { id: 'new', label: 'New File', shortcut: 'Ctrl N', onSelect: () => onAction('new') },
              { id: 'sep1', type: 'separator' },
              { id: 'save', label: 'Save', shortcut: 'Ctrl S', onSelect: () => onAction('save') },
            ],
          },
        ]}
      />,
    );

    expect(document.querySelector('button')).toBeNull();
    await user.click(screen.getByRole('menuitem', { name: 'File' }));
    const item = await screen.findByRole('menuitem', { name: /New File/i });
    await user.click(item);
    expect(onAction).toHaveBeenCalledWith('new');
  });

  it('supports ArrowRight between MenuBar menus and ArrowDown/Enter inside Menu', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onFind = vi.fn();
    render(
      <MenuBar
        menus={[
          {
            id: 'file',
            label: 'File',
            items: [
              { id: 'new', label: 'New File', onSelect: vi.fn() },
              { id: 'save', label: 'Save', onSelect: onSave },
            ],
          },
          {
            id: 'search',
            label: 'Search',
            items: [{ id: 'find', label: 'Find', onSelect: onFind }],
          },
        ]}
      />,
    );

    const fileTrigger = screen.getByRole('menuitem', { name: 'File' });
    fileTrigger.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('menuitem', { name: 'Search' })).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{ArrowLeft}');
    expect(fileTrigger).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{ArrowDown}');
    const newItem = await screen.findByRole('menuitem', { name: 'New File' });
    expect(document.activeElement).toBe(newItem);
    await user.keyboard('{ArrowDown}');
    const saveItem = screen.getByRole('menuitem', { name: 'Save' });
    expect(document.activeElement).toBe(saveItem);
    await user.keyboard('{Enter}');
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});

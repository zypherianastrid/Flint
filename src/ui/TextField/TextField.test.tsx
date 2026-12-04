import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TextField } from './TextField';
import { SearchField } from '../SearchField/SearchField';
import { NumberField } from '../NumberField/NumberField';

describe('TextField, SearchField, and NumberField', () => {
  it('renders TextField without any native <input> or <textarea> and updates value on typing', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <TextField label="File name" placeholder="untitled.ts" defaultValue="" onChange={onChange} />,
    );

    expect(container.querySelector('input, textarea')).toBeNull();
    const textbox = screen.getByRole('textbox', { name: 'File name' });
    await user.click(textbox);
    await user.type(textbox, 'search.ts');
    expect(onChange).toHaveBeenLastCalledWith('search.ts');
  });

  it('clears SearchField when clear button is clicked and submits on Enter', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onChange = vi.fn();
    const { container } = render(
      <SearchField
        label="Filter files"
        placeholder="Filter files…"
        defaultValue="search"
        onChange={onChange}
        onSubmit={onSubmit}
      />,
    );

    expect(container.querySelector('input')).toBeNull();
    const box = screen.getByRole('textbox', { name: 'Filter files' });
    box.focus();
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledWith('search');

    const clearBtn = screen.getByRole('button', { name: 'Clear search' });
    await user.click(clearBtn);
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('increments and decrements NumberField within min/max bounds without native input', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <NumberField label="Font size" defaultValue={14} min={10} max={24} step={2} onChange={onChange} />,
    );

    expect(container.querySelector('input')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Increase Font size' }));
    expect(onChange).toHaveBeenLastCalledWith(16);
    await user.click(screen.getByRole('button', { name: 'Decrease Font size' }));
    expect(onChange).toHaveBeenLastCalledWith(14);
  });
});

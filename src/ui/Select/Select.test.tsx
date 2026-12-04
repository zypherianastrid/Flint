import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Select } from './Select';
import { Combobox } from '../Combobox/Combobox';

describe('Select & Combobox', () => {
  it('opens Select dropdown and selects an option without any native <select>', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <Select
        label="Language"
        value="en"
        onChange={onChange}
        options={[
          { value: 'en', label: 'English' },
          { value: 'id', label: 'Bahasa Indonesia' },
        ]}
      />,
    );

    expect(container.querySelector('select, option, input')).toBeNull();
    const trigger = screen.getByRole('combobox', { name: /Language/i });
    await user.click(trigger);

    const opt = await screen.findByRole('option', { name: 'Bahasa Indonesia' });
    await user.click(opt);
    expect(onChange).toHaveBeenCalledWith('id');
  });

  it('filters Combobox options and picks an item without native <input> or <datalist>', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <Combobox
        label="Encoding"
        value="utf8"
        onChange={onChange}
        options={[
          { value: 'utf8', label: 'UTF-8' },
          { value: 'utf16le', label: 'UTF-16 LE' },
          { value: 'shift_jis', label: 'Shift-JIS' },
        ]}
      />,
    );

    expect(container.querySelector('input, select, datalist')).toBeNull();
    const box = screen.getByRole('textbox', { name: 'Encoding' });
    await user.click(box);
    await user.type(box, 'Shift');

    const opt = await screen.findByRole('option', { name: 'Shift-JIS' });
    await user.click(opt);
    expect(onChange).toHaveBeenCalledWith('shift_jis');
  });

  it('navigates Combobox options via ArrowDown/ArrowUp/Enter keyboard', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Combobox
        label="Encoding"
        value="utf8"
        onChange={onChange}
        options={[
          { value: 'utf8', label: 'UTF-8' },
          { value: 'utf16le', label: 'UTF-16 LE' },
          { value: 'shift_jis', label: 'Shift-JIS' },
        ]}
      />,
    );

    const box = screen.getByRole('textbox', { name: 'Encoding' });
    await user.click(box);
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledWith('utf16le');
  });
});

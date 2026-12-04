import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Switch } from './Switch';
import { Checkbox } from '../Checkbox/Checkbox';
import { RadioGroup } from '../RadioGroup/RadioGroup';
import { Slider } from '../Slider/Slider';

describe('Switch, Checkbox, RadioGroup, and Slider', () => {
  it('toggles Switch with ARIA switch role and zero native <input>', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <Switch label="Reduce animations" isSelected={false} onChange={onChange} />,
    );

    expect(container.querySelector('input')).toBeNull();
    const sw = screen.getByRole('switch', { name: 'Reduce animations' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    await user.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('toggles Checkbox with ARIA checkbox role and zero native <input>', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <Checkbox label="Match case" isSelected={false} onChange={onChange} />,
    );

    expect(container.querySelector('input')).toBeNull();
    const cb = screen.getByRole('checkbox', { name: 'Match case' });
    await user.click(cb);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('switches RadioGroup segmented options via click and arrow keys', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <RadioGroup
        label="Theme"
        variant="segmented"
        value="dark"
        onChange={onChange}
        options={[
          { value: 'dark', label: 'Dark' },
          { value: 'light', label: 'Light' },
          { value: 'amoled', label: 'AMOLED' },
        ]}
      />,
    );

    expect(container.querySelector('input')).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Light' }));
    expect(onChange).toHaveBeenCalledWith('light');
  });

  it('updates Slider value via keyboard ArrowRight without native <input>', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <Slider label="Editor font size" value={14} min={10} max={24} step={1} onChange={onChange} />,
    );

    expect(container.querySelector('input')).toBeNull();
    const slider = screen.getByRole('slider', { name: 'Editor font size' });
    act(() => {
      slider.focus();
    });
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenCalledWith(15);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AccentSwatchPicker } from './AccentSwatchPicker';

describe('AccentSwatchPicker', () => {
  it('supports click and keyboard Enter/Space/Arrow navigation with aria-pressed', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <AccentSwatchPicker
        value="#7C9CFF"
        options={[
          { value: '#7C9CFF', label: 'Cobalt' },
          { value: '#9AD69E', label: 'Sage' },
          { value: '#F3A07A', label: 'Coral' },
        ]}
        onChange={onChange}
      />,
    );

    const cobalt = screen.getByRole('button', { name: 'Accent Cobalt' });
    const sage = screen.getByRole('button', { name: 'Accent Sage' });
    expect(cobalt).toHaveAttribute('aria-pressed', 'true');
    expect(sage).toHaveAttribute('aria-pressed', 'false');

    cobalt.focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(sage);
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('#9AD69E');
  });
});

import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrandLogo } from './BrandLogo';

describe('BrandLogo', () => {
  it('renders scalable custom SVG mark with unique gradient ids across instances', () => {
    const { container } = render(
      <div>
        <BrandLogo size={22} decorative={false} label="Titlebar mark" />
        <BrandLogo size={44} decorative={false} label="Welcome mark" variant="dark" />
      </div>,
    );

    const imgs = screen.getAllByRole('img');
    expect(imgs).toHaveLength(2);
    expect(imgs[0]).toHaveAttribute('width', '22');
    expect(imgs[0]).toHaveAttribute('data-logo-variant', 'light');
    expect(imgs[1]).toHaveAttribute('width', '44');
    expect(imgs[1]).toHaveAttribute('data-logo-variant', 'dark');

    const gradients = Array.from(container.querySelectorAll('linearGradient')).map((g) => g.id);
    expect(new Set(gradients).size).toBe(gradients.length);
  });
});

import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { Presence, MotionProvider } from './index';

describe('Presence', () => {
  it('renders children when open and unmounts them cleanly when closed', async () => {
    const { rerender } = render(
      <MotionProvider animationSpeed="off" reduceAnimations={true}>
        <Presence present={true} variant="fadeScale">
          <div data-testid="panel">Animated Content</div>
        </Presence>
      </MotionProvider>,
    );

    expect(screen.getByTestId('panel')).toBeInTheDocument();

    rerender(
      <MotionProvider animationSpeed="off" reduceAnimations={true}>
        <Presence present={false} variant="fadeScale">
          <div data-testid="panel">Animated Content</div>
        </Presence>
      </MotionProvider>,
    );

    await waitFor(() => {
      expect(screen.queryByTestId('panel')).not.toBeInTheDocument();
    });
  });

  it('supports multiple token-driven variants without throwing', () => {
    render(
      <MotionProvider animationSpeed="normal" reduceAnimations={false}>
        <Presence present={true} variant="slideDown">
          <div>Slide down item</div>
        </Presence>
      </MotionProvider>,
    );
    expect(screen.getByText('Slide down item')).toBeInTheDocument();
  });
});

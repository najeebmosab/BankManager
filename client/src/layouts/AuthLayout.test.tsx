import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it } from 'vitest';
import { SuccessMark } from '@/components/feedback/SuccessMark';
import baseStyles from '@/styles/base.css?raw';
import { AuthHeading, AuthLayout } from './AuthLayout';

function renderLayout() {
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <AuthLayout>
          <SuccessMark />
          <AuthHeading title="Synthetic title" description="Synthetic description." />
        </AuthLayout>
      ),
    },
  ]);
  return render(<RouterProvider router={router} />);
}

describe('AuthLayout', () => {
  it('has one main landmark with the heading, and hides the decorative panel', () => {
    renderLayout();

    const main = screen.getByRole('main');
    expect(within(main).getByRole('heading', { level: 1 })).toHaveTextContent('Synthetic title');
    expect(screen.getByText(/every shekel accounted for/).closest('[aria-hidden]')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(main).toHaveTextContent(
      'Educational project · simulated money · synthetic data · not a banking system',
    );
  });

  it('offers a skip link that moves focus without changing the address', async () => {
    renderLayout();

    await userEvent.tab();
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');

    expect(screen.getByRole('main')).toHaveFocus();
  });

  // jsdom computes no animation: the browser run checks the effect (motion.spec.ts).
  it('moves only through CSS animations, which reduced motion neutralizes (T-UI-06)', () => {
    const { container } = renderLayout();

    expect(container.querySelector('.animate-enter')).not.toBeNull();
    expect(container.querySelector('.animate-pop')).not.toBeNull();
    // No style set by a script, which the stylesheet rule could not override.
    expect(container.querySelector('main [style]')).toBeNull();
    const reduced = baseStyles.slice(baseStyles.indexOf('prefers-reduced-motion: reduce'));
    expect(reduced).toContain('animation-duration: 1ms !important');
    expect(reduced).toContain('transition-duration: 0s !important');
  });
});

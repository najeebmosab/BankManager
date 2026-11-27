import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, type RouteObject } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it, vi } from 'vitest';
import { routes } from './routes';

function renderAt(path: string, definitions: RouteObject[] = routes) {
  const router = createMemoryRouter(definitions, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
}

describe('router', () => {
  it('renders the temporary development page at the root', () => {
    renderAt('/');

    expect(screen.getByRole('heading', { level: 1, name: 'BankManager' })).toBeInTheDocument();
    expect(screen.getByText(/not the final interface/i)).toBeInTheDocument();
  });

  it('shows the not-found page for an unknown path and navigates back', async () => {
    renderAt('/customers');

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Back to the start page' }));
    expect(await screen.findByRole('heading', { name: 'BankManager' })).toBeInTheDocument();
  });

  it('shows a safe error page when a route fails to render', () => {
    // React and the router report the caught error; keep the test output clean.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const Broken = (): never => {
      throw new Error('internal-detail');
    };

    // The real root route, with only its page replaced by one that fails.
    const [root] = routes;
    if (!root) throw new Error('The root route is missing.');
    renderAt('/', [{ ...root, index: false, children: [{ index: true, element: <Broken /> }] }]);

    expect(screen.getByRole('alert')).toHaveTextContent('The page could not be displayed.');
    expect(document.body).not.toHaveTextContent('internal-detail');
  });
});

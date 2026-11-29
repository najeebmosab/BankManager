import { render, screen } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import FormFieldsSection from '@/showcase/sections/30-form-fields';
import FormValidationSection from '@/showcase/sections/31-form-validation';
import FilterControlsSection from '@/showcase/sections/32-filter-controls';
import DialogsSection from '@/showcase/sections/33-dialogs';

beforeAll(() => {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

describe('form and dialog showcase sections', () => {
  it.each([
    ['form fields', FormFieldsSection],
    ['form validation', FormValidationSection],
    ['filter controls', FilterControlsSection],
    ['dialogs', DialogsSection],
  ])('renders %s without errors or warnings', (_name, Section) => {
    const error = vi.spyOn(console, 'error');
    const warn = vi.spyOn(console, 'warn');
    const router = createMemoryRouter([{ path: '/', element: <Section /> }]);

    render(<RouterProvider router={router} />);

    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThan(0);
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});

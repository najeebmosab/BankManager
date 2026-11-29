import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Alert } from '@/components/ui/alert';
import { LiveRegion } from '@/components/ui/live-region';
import { Banner } from './Banner';
import { ErrorState } from './ErrorState';
import { FilteredEmptyState } from './FilteredEmptyState';
import { LoadingSkeleton } from './LoadingSkeleton';
import { PermissionDenied } from './PermissionDenied';
import { UnresolvedOperationWarning } from './UnresolvedOperationWarning';

describe('Alert and Banner', () => {
  it('is silent as static content and takes its live role from the tone or the caller', () => {
    const { rerender } = render(<Alert tone="danger">Refused</Alert>);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    rerender(
      <Alert tone="danger" live>
        Refused
      </Alert>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Refused');

    rerender(
      <Alert tone="danger" role="status">
        Refused
      </Alert>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Refused');
  });

  it('announces a banner as status', () => {
    render(<Banner tone="warning" title="You appear to be offline" />);

    expect(screen.getByRole('status')).toHaveTextContent('You appear to be offline');
  });

  it('shows only the caller wording in the unresolved warning, with no dismiss control', () => {
    render(<UnresolvedOperationWarning title="Given title">Given text</UnresolvedOperationWarning>);

    expect(screen.getByRole('status')).toHaveTextContent(/^Given titleGiven text$/);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('states', () => {
  it('offers retry and shows the request ID', async () => {
    const onRetry = vi.fn();
    render(<ErrorState requestId="req_test" onRetry={onRetry} />);

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(onRetry).toHaveBeenCalledOnce();
    expect(screen.getByText('req_test')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy request ID' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('This information could not be loaded');
  });

  it('offers navigation instead of retry for a non-retryable error', () => {
    render(<ErrorState actions={<a href="/home">Home</a>} />);

    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument();
  });

  it('clears filters', async () => {
    const onClear = vi.fn();
    render(<FilteredEmptyState onClear={onClear} />);

    await userEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));

    expect(onClear).toHaveBeenCalledOnce();
  });

  it('gives a refused page a focusable main heading', () => {
    render(<PermissionDenied actions={<a href="/profile">Profile</a>} />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveAttribute('tabindex', '-1');
  });

  it.each([
    ['table', 6],
    ['stats', 4],
    ['details', 6],
  ] as const)('shows one Loading status for the %s shape', (shape, count) => {
    const { container } = render(<LoadingSkeleton shape={shape} />);

    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent(/^Loading$/);
    expect(container.querySelectorAll('[data-skeleton-item]')).toHaveLength(count);
  });

  it('keeps a live region mounted while empty', () => {
    const { rerender } = render(<LiveRegion />);
    const region = screen.getByRole('status');
    expect(region).toBeEmptyDOMElement();

    rerender(<LiveRegion>3 results</LiveRegion>);

    expect(screen.getByRole('status')).toBe(region);
    expect(region).toHaveTextContent('3 results');
  });
});

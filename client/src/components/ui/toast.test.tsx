import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type ToastInput, useToast } from '@/hooks/use-toast';
import { ToastProvider } from './toast';

function Trigger(input: ToastInput) {
  const { toast } = useToast();
  return (
    <button
      type="button"
      onClick={() => {
        toast(input);
      }}
    >
      Show
    </button>
  );
}

function show(input: ToastInput) {
  render(
    <ToastProvider>
      <Trigger {...input} />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Show' }));
}

// The visible toast is a list item; Radix also renders a temporary announcement.
const visibleToasts = () => screen.queryAllByRole('listitem');
const wait = (milliseconds: number) => {
  act(() => {
    vi.advanceTimersByTime(milliseconds);
  });
};

describe('Toast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(['success', 'info'] as const)('removes a %s message after 6 seconds', (tone) => {
    show({ message: 'Customer saved', tone });

    wait(5900);
    expect(visibleToasts()).toHaveLength(1);
    wait(200);
    expect(visibleToasts()).toHaveLength(0);
  });

  it.each(['warning', 'danger'] as const)('keeps a %s message until dismissed', (tone) => {
    show({ message: 'Not confirmed', tone });

    wait(60_000);
    expect(visibleToasts()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss message' }));

    expect(visibleToasts()).toHaveLength(0);
  });

  it('announces politely, also for errors', () => {
    show({ message: 'Not confirmed', tone: 'danger' });
    wait(100);

    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toHaveTextContent('Not confirmed');
  });

  it('requires the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => render(<Trigger message="x" />)).toThrow('ToastProvider');
  });
});

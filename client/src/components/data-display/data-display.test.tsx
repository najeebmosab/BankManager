import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Card } from '@/components/ui/card';
import { StatCard } from '@/components/ui/stat-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { type StatusSelection, statusStyle } from '@/components/ui/status-badge-map';
import { ToastProvider } from '@/components/ui/toast';
import { CopyableValue } from './CopyableValue';
import { DescriptionList } from './DescriptionList';
import { Money } from './Money';
import { ReviewSummary } from './ReviewSummary';
import { SubjectSummary } from './SubjectSummary';

describe('StatusBadge', () => {
  it.each<[StatusSelection, string, string]>([
    [{ kind: 'customer', status: 'suspended' }, 'warning', 'Suspended'],
    [{ kind: 'account', status: 'frozen' }, 'info', 'Frozen'],
    [{ kind: 'employee', status: 'pending' }, 'warning', 'Awaiting activation'],
    [{ kind: 'transaction', status: 'transfer' }, 'primary', 'Transfer'],
    [{ kind: 'outcome', status: 'unknown' }, 'warning', 'Transaction status unconfirmed'],
  ])('maps %o to its tone and word', (selection, tone, label) => {
    const { container } = render(<StatusBadge {...selection} />);

    expect(statusStyle(selection).tone).toBe(tone);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('cards', () => {
  it('is a named region only when titled', () => {
    render(
      <>
        <Card title="Account">Body</Card>
        <Card>Plain</Card>
      </>,
    );

    expect(screen.getAllByRole('region')).toHaveLength(1);
    expect(screen.getByRole('region', { name: 'Account' })).toHaveTextContent('Body');
  });

  it('shows a stat with its label, value, and caption', () => {
    render(<StatCard label="Customers" value="12,480" caption="As of now" />);

    expect(screen.getByText('Customers')).toBeInTheDocument();
    expect(screen.getByText('12,480')).toBeInTheDocument();
    expect(screen.getByText('As of now')).toBeInTheDocument();
  });
});

describe('values', () => {
  it('formats money from agorot', () => {
    render(<Money minor={1234550} signed />);

    expect(screen.getByText('+₪12,345.50')).toBeInTheDocument();
  });

  it('shows an em dash for empty values but keeps zero', () => {
    render(
      <DescriptionList
        items={[
          { label: 'Closed', value: null },
          { label: 'Note', value: '' },
          { label: 'Count', value: 0 },
        ]}
      />,
    );

    expect(screen.getAllByRole('definition').map((node) => node.textContent)).toEqual([
      '—',
      '—',
      '0',
    ]);
  });

  it('shows a subject and a review with only the given wording', () => {
    render(
      <>
        <SubjectSummary title="Dana Example" meta="C-1" />
        <ReviewSummary
          amountLabel="Sample amount"
          amountMinor={25000}
          currencyLabel="Currency words"
          items={[{ label: 'Operation', value: 'Sample' }]}
        />
      </>,
    );

    expect(screen.getByText('Dana Example')).toBeInTheDocument();
    expect(screen.getByText('₪250.00')).toBeInTheDocument();
    expect(screen.getByText('Currency words')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('CopyableValue', () => {
  it('copies and announces without a toast provider', async () => {
    const user = userEvent.setup();
    render(<CopyableValue value="IL-000-1" label="account number" />);

    await user.click(screen.getByRole('button', { name: 'Copy account number' }));

    expect(await navigator.clipboard.readText()).toBe('IL-000-1');
    expect(await screen.findByText('Copied to the clipboard')).toBeInTheDocument();
  });

  it('reports a failed copy as an error toast', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    render(
      <ToastProvider>
        <CopyableValue value="IL-000-1" label="account number" />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Copy account number' }));

    expect((await screen.findAllByText('Could not copy to the clipboard')).length).toBeGreaterThan(
      0,
    );
    expect(screen.queryByText('Copied to the clipboard')).not.toBeInTheDocument();
  });
});

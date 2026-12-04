import type { ReactNode } from 'react';
import type { DescriptionItem } from '@/components/data-display/DescriptionList';
import { StatusBadge } from '@/components/ui/status-badge';
import { type Account, ACCOUNT_TYPE_LABEL } from '@/features/accounts/account-model';
import { fullName } from '@/features/customers/customer-model';
import { formatMoney } from '@/lib/money';
import { OPERATION_LABEL, OPERATION_NOUN, type TransactionType } from './transaction-model';

export const CURRENCY_LABEL = 'Israeli new shekel (ILS)';

/** One side of an operation as the employee may see it. */
export interface AccountSide {
  id: string;
  /** Absent without `accounts.view`. */
  accountNumber?: string | undefined;
  /** From an account the picker listed; owner only with `customers.view`. */
  account?: Account | undefined;
}

function sideValue(side: AccountSide): ReactNode {
  const number = side.accountNumber ?? side.account?.accountNumber;
  if (number === undefined) {
    return <span className="text-fg-muted">Shown only with account access</span>;
  }
  const account = side.account;
  const meta = account
    ? [
        account.customer ? fullName(account.customer) : undefined,
        ACCOUNT_TYPE_LABEL[account.accountType],
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  return (
    <span className="flex flex-col">
      <span className="tabular-nums">{number}</span>
      {meta ? <span className="text-sm text-fg-muted">{meta}</span> : null}
    </span>
  );
}

/** The rows of a review, receipt, or recovery summary, in reading order (TXN-D). */
export function operationItems(
  kind: TransactionType,
  sides: { source?: AccountSide | undefined; destination?: AccountSide | undefined },
  description: string | null,
): DescriptionItem[] {
  return [
    { label: 'Operation', value: <StatusBadge kind="transaction" status={kind} /> },
    ...(sides.source ? [{ label: 'From account', value: sideValue(sides.source) }] : []),
    ...(kind === 'deposit' ? [{ label: 'From', value: 'Cash received' }] : []),
    ...(sides.destination ? [{ label: 'To account', value: sideValue(sides.destination) }] : []),
    ...(kind === 'withdrawal' ? [{ label: 'To', value: 'Cash handed to the customer' }] : []),
    { label: 'Currency', value: 'ILS' },
    { label: 'Description', value: <span className="wrap-anywhere">{description ?? ''}</span> },
  ];
}

/** "Withdrawal of ₪1,250.00" for the shell warning and the blocked step. */
export function operationPhrase(kind: TransactionType, amountMinor: number): string {
  return `${OPERATION_LABEL[kind]} of ${formatMoney(amountMinor)}`;
}

/** "this withdrawal of ₪1,250.00" for running text. */
export function operationNounPhrase(kind: TransactionType, amountMinor: number): string {
  return `${OPERATION_NOUN[kind]} of ${formatMoney(amountMinor)}`;
}

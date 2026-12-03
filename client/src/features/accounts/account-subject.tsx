import type { SubjectSummaryProps } from '@/components/data-display/SubjectSummary';
import { formatMoney } from '@/lib/money';
import { StatusBadge } from '@/components/ui/status-badge';
import { fullName } from '@/features/customers/customer-model';
import { type Account, ACCOUNT_TYPE_LABEL, type AccountStatus } from './account-model';

/**
 * Which account a dialog is about: number, then type, holder (only when the answer
 * carried it, that is, with `customers.view`), and balance, then status (ACC-D2 to D4).
 */
export function accountSubject(
  account: Account,
  status: AccountStatus = account.status,
): SubjectSummaryProps {
  const parts = [
    `${ACCOUNT_TYPE_LABEL[account.accountType]} account`,
    ...(account.customer ? [fullName(account.customer)] : []),
    `Balance ${formatMoney(account.balanceMinor)}`,
  ];
  return {
    title: <span className="wrap-anywhere tabular-nums">{account.accountNumber}</span>,
    meta: parts.join(' · '),
    status: <StatusBadge kind="account" status={status} />,
  };
}

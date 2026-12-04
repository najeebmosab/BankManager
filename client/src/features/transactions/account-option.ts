import type { RadioOption } from '@/components/forms/RadioOptions';
import {
  type Account,
  ACCOUNT_STATUS_LABEL,
  ACCOUNT_TYPE_LABEL,
} from '@/features/accounts/account-model';
import { fullName } from '@/features/customers/customer-model';
import { formatMoney } from '@/lib/money';

/**
 * One account of a picker (TXN-D): named by number, type, owner (only when the server
 * embedded it, `customers.view`), balance, and status. Frozen and closed accounts are
 * disabled with a text reason; the customer's status is decided by the server (Q-01).
 */
export function accountOption(account: Account): RadioOption {
  const owner = account.customer ? `${fullName(account.customer)} · ` : '';
  const usable = account.status === 'active';
  return {
    value: account.id,
    label: `${account.accountNumber} · ${ACCOUNT_TYPE_LABEL[account.accountType]}`,
    hint: usable
      ? `${owner}${formatMoney(account.balanceMinor)} · ${ACCOUNT_STATUS_LABEL[account.status]}`
      : `${owner}Account ${ACCOUNT_STATUS_LABEL[account.status].toLowerCase()} — cannot be used`,
    // Frozen and closed accounts only; customer status is decided by the server (Q-01).
    disabled: !usable,
  };
}

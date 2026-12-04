import { TextLink } from '@/components/ui/link';
import { accountPath } from '@/features/accounts/account-api';
import type { Transaction } from './transaction-model';

/** "Cash" without an account; a link to the account only with `accounts.view`. */
export function AccountSideCell({
  reference,
  linked,
}: {
  reference: Transaction['source'];
  linked: boolean;
}) {
  if (!reference) return <span className="text-fg-muted">Cash</span>;
  const number = <span className="whitespace-nowrap tabular-nums">{reference.accountNumber}</span>;
  return linked ? <TextLink to={accountPath(reference.id)}>{number}</TextLink> : number;
}

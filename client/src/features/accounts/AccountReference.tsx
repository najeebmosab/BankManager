import { TextLink } from '@/components/ui/link';
import { accountPath } from './account-api';
import type { Transaction } from './account-model';

/**
 * The other side of a transaction: "Cash" without an account, the number alone for this
 * account, and a link to another account (`accounts.view`, held by every reader of
 * API-22).
 */
export function AccountReference({
  reference,
  accountId,
}: {
  reference: Transaction['source'];
  accountId: string;
}) {
  if (!reference) return <span className="text-fg-muted">Cash</span>;
  const number = <span className="whitespace-nowrap tabular-nums">{reference.accountNumber}</span>;
  return reference.id === accountId ? (
    number
  ) : (
    <TextLink to={accountPath(reference.id)}>{number}</TextLink>
  );
}

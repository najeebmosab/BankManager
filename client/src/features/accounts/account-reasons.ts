import type { CustomerStatus } from '@/features/customers/customer-model';
import type { Account } from './account-model';

interface Reason {
  tone: 'info' | 'warning';
  title: string;
  text: string;
}

/**
 * Why money cannot move on this account (ACC-04): the account's status first, then the
 * customer's, which is known only with `customers.view` (`null` otherwise).
 */
export function unavailableReason(
  account: Pick<Account, 'status'>,
  customerStatus: CustomerStatus | null,
): Reason | null {
  if (account.status === 'frozen') {
    return {
      tone: 'info',
      title: 'This account is frozen',
      text: 'No deposit, withdrawal, or transfer is possible. It must be unfrozen before it can be used, emptied, or closed.',
    };
  }
  if (account.status === 'closed') {
    return {
      tone: 'info',
      title: 'This account is closed',
      text: 'Closure is permanent: the account cannot be reopened, frozen, or used. Its history is kept.',
    };
  }
  if (customerStatus === 'suspended') {
    return {
      tone: 'warning',
      title: 'The account holder is suspended',
      text: 'No financial operation is possible until the customer is reactivated. The account itself stays active.',
    };
  }
  if (customerStatus === 'inactive') {
    return {
      tone: 'warning',
      title: 'The account holder is inactive',
      text: 'No financial operation is possible while the customer is inactive.',
    };
  }
  return null;
}

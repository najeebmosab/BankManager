import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  type LucideIcon,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { TransactionType } from '@/features/transactions/transaction-model';
import { startPermissions } from '@/features/transactions/transaction-model';
import { type PermissionKey, useCan } from '@/lib/permissions';
import { cn } from '@/lib/utils';

export type QuickAction =
  { kind: 'money'; operation: TransactionType } | { kind: 'customer' } | { kind: 'account' };

interface ActionDefinition {
  label: string;
  icon: LucideIcon;
  action: QuickAction;
  /** Every key is needed (BR-RPT-05); the server decides. */
  permissions: readonly PermissionKey[];
}

const ACTIONS: readonly ActionDefinition[] = [
  {
    label: 'Deposit',
    icon: ArrowDownToLine,
    action: { kind: 'money', operation: 'deposit' },
    permissions: startPermissions('deposit'),
  },
  {
    label: 'Withdraw',
    icon: ArrowUpFromLine,
    action: { kind: 'money', operation: 'withdrawal' },
    permissions: startPermissions('withdrawal'),
  },
  {
    label: 'Transfer',
    icon: ArrowLeftRight,
    action: { kind: 'money', operation: 'transfer' },
    permissions: startPermissions('transfer'),
  },
  {
    label: 'New customer',
    icon: UserPlus,
    action: { kind: 'customer' },
    permissions: ['customers.create'],
  },
  {
    label: 'Open account',
    icon: Wallet,
    action: { kind: 'account' },
    permissions: ['accounts.create', 'customers.view'],
  },
];

/**
 * DSH-01 quick actions: a labelled navigation group of the permitted actions only. Each
 * opens the existing dialog of its page. Phones show two equal columns.
 */
export function QuickActions({ onStart }: { onStart: (action: QuickAction) => void }) {
  const can = useCan();
  const permitted = ACTIONS.filter((definition) => can(...definition.permissions));
  if (permitted.length === 0) return null;

  return (
    <nav
      aria-label="Quick actions"
      className={cn(
        'grid grid-cols-2 gap-2 xs:flex xs:flex-wrap',
        // An odd last button takes the whole row on phones.
        'max-xs:[&>:last-child:nth-child(odd)]:col-span-full',
      )}
    >
      {permitted.map((definition, index) => (
        <Button
          key={definition.label}
          variant={index === 0 && definition.action.kind === 'money' ? 'primary' : 'secondary'}
          onClick={() => {
            onStart(definition.action);
          }}
        >
          <definition.icon aria-hidden="true" />
          {definition.label}
        </Button>
      ))}
    </nav>
  );
}

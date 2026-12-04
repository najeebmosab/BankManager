import { Link, useLocation } from 'react-router';
import { UnresolvedOperationWarning } from '@/components/feedback/UnresolvedOperationWarning';
import { Button } from '@/components/ui/button';
import { operationPhrase } from './operation-summary';
import { RECOVERY_PATH, usePendingOperation } from './transaction-api';
import { isPendingOperation } from './transaction-model';

/**
 * The shell warning (D-07 placement; design delta §4): on every signed-in page while the
 * server lists the employee's own pending operation (API-52). It cannot be dismissed. A
 * failed read keeps the last answer, so the warning never disappears because the server
 * could not be asked. The query refreshes on mount, on focus, and after every financial
 * request; the same text is not announced again.
 */
export function PendingOperationWarning() {
  const { pathname } = useLocation();
  const { data } = usePendingOperation();
  if (!isPendingOperation(data)) return null;
  return (
    <UnresolvedOperationWarning
      title="An operation has no confirmed outcome"
      actions={
        pathname === RECOVERY_PATH ? null : (
          <Button size="sm" asChild>
            <Link to={RECOVERY_PATH}>Resolve it</Link>
          </Button>
        )
      }
    >
      <p>{`${operationPhrase(data.operation, data.amountMinor)}. Do not enter it again.`}</p>
    </UnresolvedOperationWarning>
  );
}

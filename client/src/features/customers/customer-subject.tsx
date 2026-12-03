import type { SubjectSummaryProps } from '@/components/data-display/SubjectSummary';
import { StatusBadge } from '@/components/ui/status-badge';
import { type Customer, type CustomerStatus, fullName } from './customer-model';

/** Who a dialog is about: name, then number, then status (CUS-D3 to CUS-D5). */
export function customerSubject(
  customer: Customer,
  status: CustomerStatus = customer.status,
): SubjectSummaryProps {
  return {
    title: <span className="wrap-anywhere">{fullName(customer)}</span>,
    meta: <span className="tabular-nums">{customer.customerNumber}</span>,
    status: <StatusBadge kind="customer" status={status} />,
  };
}

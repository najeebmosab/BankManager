import type { CustomerDialog } from './customer-actions';
import { CustomerStatusDialog } from './CustomerStatusDialog';
import { EditCustomerDialog } from './EditCustomerDialog';

/** Mounts the open dialog; each opening starts from a new state. */
export function CustomerDialogs({
  dialog,
  onClose,
}: {
  dialog: CustomerDialog | null;
  onClose: () => void;
}) {
  if (!dialog) return null;
  const onOpenChange = (open: boolean) => {
    if (!open) onClose();
  };
  return dialog.kind === 'edit' ? (
    <EditCustomerDialog customer={dialog.customer} onOpenChange={onOpenChange} />
  ) : (
    <CustomerStatusDialog
      customer={dialog.customer}
      action={dialog.action}
      onOpenChange={onOpenChange}
    />
  );
}

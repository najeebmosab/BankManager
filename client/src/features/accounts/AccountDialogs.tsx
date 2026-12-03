import type { AccountDialog } from './account-actions';
import { AccountStatusDialog } from './AccountStatusDialog';

/** Mounts the open lifecycle dialog; each opening starts from a new state. */
export function AccountDialogs({
  dialog,
  onChange,
}: {
  dialog: AccountDialog | null;
  /** `null` closes; another dialog replaces this one (Unfreeze from ACC-D4). */
  onChange: (dialog: AccountDialog | null) => void;
}) {
  if (!dialog) return null;
  return (
    <AccountStatusDialog
      key={`${dialog.account.id}-${dialog.action}`}
      account={dialog.account}
      action={dialog.action}
      onOpenChange={(open) => {
        if (!open) onChange(null);
      }}
      onSwitch={(account, action) => {
        onChange({ account, action });
      }}
    />
  );
}

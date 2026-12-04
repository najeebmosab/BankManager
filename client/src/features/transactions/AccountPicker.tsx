import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FieldValues, Path } from 'react-hook-form';
import { RadioGroupField } from '@/components/forms/RadioGroupField';
import { SearchInput } from '@/components/forms/SearchInput';
import { Button } from '@/components/ui/button';
import { useAccountList } from '@/features/accounts/account-api';
import type { Account } from '@/features/accounts/account-model';
import { accountOption } from './account-option';

/** The picker lists at most five matches without scrolling inside itself (TXN-D). */
const PICKER_MATCHES = 5;
/** The smallest page API-16 serves; only the first matches are shown. */
const PICKER_PAGE_SIZE = 20;

export interface AccountPickerProps<T extends FieldValues> {
  name: Path<T>;
  label: string;
  /** The account currently chosen, kept listed while a search runs or excludes it. */
  selected: Account | undefined;
  /** Every listed account is remembered, so the review can name what was chosen. */
  onSeen: (accounts: readonly Account[]) => void;
  disabled?: boolean;
}

/**
 * Search by account number (API-16; not personal data) and choose one account. Owner
 * names appear only when the server embedded them (`customers.view`).
 */
export function AccountPicker<T extends FieldValues>({
  name,
  label,
  selected,
  onSeen,
  disabled = false,
}: AccountPickerProps<T>) {
  const [search, setSearch] = useState('');
  const query = useAccountList({
    page: 1,
    pageSize: PICKER_PAGE_SIZE,
    sort: 'accountNumber',
    order: 'asc',
    search,
  });
  const rows = query.data?.data;
  const matches = (rows ?? []).slice(0, PICKER_MATCHES);
  useEffect(() => {
    if (rows) onSeen(rows.slice(0, PICKER_MATCHES));
  }, [rows, onSeen]);
  // The selected account never disappears from view (TXN-D interaction).
  const listed =
    selected && !matches.some((account) => account.id === selected.id)
      ? [selected, ...matches]
      : matches;
  const total = query.data?.pagination.totalItems;
  const status = query.isError
    ? 'Accounts could not be loaded.'
    : total === undefined
      ? 'Searching…'
      : total === 0
        ? 'No account number matches.'
        : total > PICKER_MATCHES
          ? `${String(total)} accounts match. The first ${String(PICKER_MATCHES)} are listed; narrow the search.`
          : `${String(total)} account${total === 1 ? '' : 's'} match.`;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <SearchInput
        label={`Find ${label.toLowerCase()} by account number`}
        placeholder="Find by account number"
        value={search}
        onSearch={setSearch}
        disabled={disabled}
        className="md:max-w-none"
      />
      <RadioGroupField<T>
        name={name}
        label={label}
        variant="cards"
        options={listed.map(accountOption)}
        disabled={disabled}
      />
      <div className="flex flex-wrap items-center gap-2">
        <p role="status" className="text-sm text-fg-muted">
          {status}
        </p>
        {query.isError ? (
          <Button
            size="sm"
            loading={query.isFetching}
            loadingText="Trying again…"
            onClick={() => void query.refetch()}
          >
            <RefreshCw aria-hidden="true" />
            Try again
          </Button>
        ) : null}
      </div>
    </div>
  );
}

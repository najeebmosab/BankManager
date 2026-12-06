import { Info, UserCheck } from 'lucide-react';
import { ChangeDiff } from '@/components/data-display/ChangeDiff';
import { CopyableValue } from '@/components/data-display/CopyableValue';
import { DescriptionList } from '@/components/data-display/DescriptionList';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader } from '@/components/ui/dialog';
import { DialogBody, DialogFooter } from '@/components/ui/dialog-layout';
import { formatDateTime } from '@/lib/dates';
import { employeeName } from './audit-columns';
import {
  actionLabel,
  type AuditLogEntry,
  changeRows,
  entityLabel,
  REDACTED_MARK,
} from './audit-model';

export interface AuditEntryDialogProps {
  entry: AuditLogEntry;
  /** AUD-01 filtered by this employee; offered when the entry has one. */
  onShowEmployee: (employeeId: string) => void;
  onClose: () => void;
}

/**
 * AUD-02: one entry from the loaded list (there is no single-entry endpoint). Read only:
 * no edit or delete control exists. A redacted field never shows a value.
 */
export function AuditEntryDialog({ entry, onShowEmployee, onClose }: AuditEntryDialogProps) {
  const rows = changeRows(entry.changes);
  const hasRedacted =
    entry.changes !== null && Object.values(entry.changes).includes(REDACTED_MARK);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent size="lg">
        <DialogHeader
          title={actionLabel(entry.action)}
          description="Audit entries are permanent records. They cannot be edited or deleted."
        />
        <DialogBody>
          <div className="flex flex-col gap-5">
            <DescriptionList
              items={[
                { label: 'Time', value: formatDateTime(entry.createdAt) },
                {
                  label: 'Employee',
                  value: entry.employee
                    ? `${employeeName(entry)} (${entry.employee.employeeNumber})`
                    : 'Not signed in — this happened without a signed-in employee',
                },
                { label: 'Record type', value: entityLabel(entry.entityType) },
                {
                  label: 'Record ID',
                  value: entry.entityId ? (
                    <CopyableValue value={entry.entityId} label="record ID" flow />
                  ) : null,
                },
                {
                  label: 'Request ID',
                  value: <CopyableValue value={entry.requestId} label="request ID" flow />,
                },
              ]}
            />
            {rows.length === 0 ? (
              <Alert tone="info" title="No field changes recorded">
                <span className="inline-flex items-center gap-2">
                  <Info aria-hidden="true" className="size-4" />
                  This event records no field values.
                </span>
              </Alert>
            ) : (
              <>
                <ChangeDiff rows={rows} />
                {hasRedacted ? (
                  <p className="text-sm text-fg-muted">
                    Personal data is never recorded: those fields show only that they changed.
                  </p>
                ) : null}
              </>
            )}
          </div>
        </DialogBody>
        <DialogFooter>
          {entry.employee ? (
            <Button
              variant="secondary"
              onClick={() => {
                if (entry.employee) onShowEmployee(entry.employee.id);
              }}
            >
              <UserCheck aria-hidden="true" />
              Show events by this employee
            </Button>
          ) : null}
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

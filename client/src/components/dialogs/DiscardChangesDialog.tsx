import { type RefObject, useRef } from 'react';
import { AlertDialog, AlertDialogContent, AlertDialogHeader } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog-layout';

export interface DiscardChangesDialogProps {
  open: boolean;
  /** Also called for Escape. */
  onKeepEditing: () => void;
  onDiscard: () => void;
  returnFocusRef?: RefObject<HTMLElement | null> | undefined;
}

export function DiscardChangesDialog({ open, ...props }: DiscardChangesDialogProps) {
  return open ? <DiscardChangesSession {...props} /> : null;
}

function DiscardChangesSession({
  onKeepEditing,
  onDiscard,
  returnFocusRef,
}: Omit<DiscardChangesDialogProps, 'open'>) {
  // After "Discard", whatever closes or navigates decides where focus goes.
  const discardedRef = useRef(false);

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!next) onKeepEditing();
      }}
    >
      <AlertDialogContent
        returnFocusRef={returnFocusRef}
        shouldRestoreFocus={() => !discardedRef.current}
      >
        <AlertDialogHeader
          title="Discard unsaved changes?"
          description="Your changes have not been saved and will be lost."
        />
        <DialogFooter>
          <Button data-autofocus="" onClick={onKeepEditing}>
            Keep editing
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              discardedRef.current = true;
              onDiscard();
            }}
          >
            Discard changes
          </Button>
        </DialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

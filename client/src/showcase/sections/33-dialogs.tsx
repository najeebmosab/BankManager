import { useState } from 'react';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { FormDialog } from '@/components/dialogs/FormDialog';
import { FormGrid } from '@/components/forms/FormGrid';
import type { SubmitFailure } from '@/components/forms/submit-failure';
import { TextField } from '@/components/forms/TextField';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogHeader } from '@/components/ui/dialog';
import { DialogBody, DialogFooter } from '@/components/ui/dialog-layout';
import type { DialogSize } from '@/components/ui/dialog-variants';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Demo } from '../Demo';

const SIZES: DialogSize[] = ['sm', 'md', 'lg'];

const schema = z.object({
  first: z.string().trim().min(1, 'First name is required.'),
  last: z.string().trim().min(1, 'Last name is required.'),
});

/** Simulated request; nothing leaves the browser. */
const request = (refusal?: SubmitFailure) =>
  new Promise<SubmitFailure | undefined>((resolve) => {
    window.setTimeout(() => {
      resolve(refusal);
    }, 1200);
  });

const REFUSAL: SubmitFailure = {
  title: 'Nothing was saved',
  message: 'The record changed meanwhile. Review it and try again.',
  requestId: 'req_demo0001',
};

type Open = 'form' | 'form-error' | 'confirm' | 'destructive' | 'confirm-error' | null;

export default function DialogsSection() {
  const [open, setOpen] = useState<Open>(null);
  const [size, setSize] = useState<DialogSize | null>(null);
  const [result, setResult] = useState('');

  const show = (next: Open) => () => {
    setResult('');
    setOpen(next);
  };
  const change = (next: boolean) => {
    if (!next) setOpen(null);
  };

  return (
    <>
      <Demo title="Sizes">
        <div className="flex flex-wrap gap-2">
          {SIZES.map((value) => (
            <Button
              key={value}
              onClick={() => {
                setSize(value);
              }}
            >
              Open {value}
            </Button>
          ))}
        </div>
        <Dialog
          open={size !== null}
          onOpenChange={(next) => {
            if (!next) setSize(null);
          }}
        >
          <DialogContent size={size ?? 'md'}>
            <DialogHeader title="Long content" description="The body scrolls; the rest stays." />
            <DialogBody>
              {Array.from({ length: 24 }, (_, index) => (
                <p key={index}>Synthetic line {index + 1} of the dialog body.</p>
              ))}
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button>Close</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Demo>
      <Demo title="Form dialog">
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={show('form')}>
            Add person
          </Button>
          <Button onClick={show('form-error')}>Add person (server error)</Button>
        </div>
        <FormDialog
          open={open === 'form' || open === 'form-error'}
          onOpenChange={change}
          title="Add person"
          description="All fields are required."
          schema={schema}
          defaultValues={{ first: '', last: '' }}
          submitLabel="Add person"
          progressText="Saving…"
          onSubmit={() => request(open === 'form-error' ? REFUSAL : undefined)}
          onSuccess={() => {
            setResult('Person added (simulated).');
          }}
        >
          <FormGrid>
            <TextField name="first" label="First name" />
            <TextField name="last" label="Last name" />
          </FormGrid>
        </FormDialog>
      </Demo>
      <Demo title="Confirmations">
        <div className="flex flex-wrap gap-2">
          <Button onClick={show('confirm')}>Suspend record</Button>
          <Button onClick={show('destructive')}>Deactivate record</Button>
          <Button onClick={show('confirm-error')}>Refused confirmation</Button>
        </div>
        <ConfirmDialog
          open={open === 'confirm' || open === 'destructive' || open === 'confirm-error'}
          onOpenChange={change}
          title={open === 'destructive' ? 'Deactivate record' : 'Suspend record'}
          description={
            open === 'destructive' ? 'This removes access.' : 'You can reactivate it later.'
          }
          subject={{ title: 'Test Person', meta: 'CUS-TEST0001' }}
          confirmLabel={open === 'destructive' ? 'Deactivate record' : 'Suspend record'}
          destructive={open === 'destructive'}
          onConfirm={() => request(open === 'confirm-error' ? REFUSAL : undefined)}
          onSuccess={() => {
            setResult('Status changed (simulated).');
          }}
        >
          <p>No new action will be possible for this synthetic record.</p>
        </ConfirmDialog>
        <p role="status" className="text-sm">
          {result}
        </p>
      </Demo>
      <Demo title="Sheet">
        <Sheet>
          <SheetTrigger asChild>
            <Button className="self-start">Open side panel</Button>
          </SheetTrigger>
          <SheetContent aria-describedby={undefined} className="gap-4 p-4">
            <SheetTitle>Side panel</SheetTitle>
            <SheetClose asChild>
              <Button className="self-start">Close</Button>
            </SheetClose>
          </SheetContent>
        </Sheet>
      </Demo>
    </>
  );
}

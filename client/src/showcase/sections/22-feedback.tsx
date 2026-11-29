import { Demo } from '@/showcase/Demo';
import { OfflineBanner } from '@/components/feedback/OfflineBanner';
import { PermissionsChangedBanner } from '@/components/feedback/PermissionsChangedBanner';
import { SuccessMark } from '@/components/feedback/SuccessMark';
import { UnresolvedOperationWarning } from '@/components/feedback/UnresolvedOperationWarning';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

const ALERTS = [
  ['info', 'Information', 'Dates are shown in Asia/Jerusalem time.'],
  ['success', 'Completed', 'The account was opened.'],
  ['warning', 'Check before continuing', 'This account is frozen.'],
  ['danger', 'Action refused', 'The customer still has open accounts.'],
] as const;

function ToastButtons() {
  const { toast } = useToast();
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        onClick={() => {
          toast({ message: 'Customer saved' });
        }}
      >
        Show success message
      </Button>
      <Button
        onClick={() => {
          toast({ message: 'Copied to the clipboard', tone: 'info' });
        }}
      >
        Show information message
      </Button>
      <Button
        onClick={() => {
          toast({ message: 'Check the account status', tone: 'warning' });
        }}
      >
        Show warning message
      </Button>
      <Button
        onClick={() => {
          toast({
            message: 'The change could not be confirmed. Request ID req_sample01',
            tone: 'danger',
          });
        }}
      >
        Show error message
      </Button>
    </div>
  );
}

export default function FeedbackSection() {
  return (
    <>
      <Demo title="Alerts">
        {ALERTS.map(([tone, title, text]) => (
          <Alert key={tone} tone={tone} title={title}>
            <p>{text}</p>
          </Alert>
        ))}
        <Alert tone="info" actions={<Button size="sm">Review</Button>}>
          <p>Without a title, with an action.</p>
        </Alert>
      </Demo>
      <Demo title="Page banners">
        <OfflineBanner />
        <PermissionsChangedBanner />
        <UnresolvedOperationWarning
          title="Sample warning title"
          actions={<Button size="sm">Sample action</Button>}
        >
          <p>Placeholder text supplied by the caller. No behaviour is attached.</p>
        </UnresolvedOperationWarning>
      </Demo>
      <Demo title="Toasts">
        <ToastButtons />
      </Demo>
      <Demo title="Success mark">
        <SuccessMark />
      </Demo>
    </>
  );
}

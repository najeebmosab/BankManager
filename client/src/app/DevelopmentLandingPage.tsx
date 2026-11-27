import { PageMessage } from './PageMessage';

export function DevelopmentLandingPage() {
  return (
    <PageMessage title="BankManager">
      <p>Temporary development page for the project foundation. This is not the final interface.</p>
      <p className="text-sm text-slate-600">
        Educational project. Simulated money and synthetic data only.
      </p>
    </PageMessage>
  );
}

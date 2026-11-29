import { Banner } from './Banner';

export function PermissionsChangedBanner() {
  return (
    <Banner tone="info" title="Your permissions changed">
      <p>The last action was refused. The menu and actions now reflect your current role.</p>
    </Banner>
  );
}

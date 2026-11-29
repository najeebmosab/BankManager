import { Banner } from './Banner';

export function OfflineBanner() {
  return (
    <Banner tone="warning" title="You appear to be offline">
      <p>Information may be out of date. Changes cannot be sent until the connection returns.</p>
    </Banner>
  );
}

import { Link } from 'react-router';
import { PageMessage } from './PageMessage';

export function NotFoundPage() {
  return (
    <PageMessage title="Page not found">
      <p>The address does not match any page.</p>
      <Link className="underline" to="/">
        Back to the start page
      </Link>
    </PageMessage>
  );
}

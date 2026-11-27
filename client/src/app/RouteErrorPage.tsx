import { PageMessage } from './PageMessage';

/** Shown when rendering a route fails. Error details are never displayed. */
export function RouteErrorPage() {
  return (
    <PageMessage title="Something went wrong">
      <p role="alert">The page could not be displayed.</p>
      {/* A full navigation also discards the broken application state. */}
      <a className="underline" href="/">
        Reload the application
      </a>
    </PageMessage>
  );
}

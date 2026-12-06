/**
 * The hosted portfolio demo's entry (docs/demo/DEMO_ARCHITECTURE.md): no registration, no
 * password. A visitor picks one of the seeded roles; the server issues a short session
 * for it. Shown only when the build sets `VITE_DEMO_MODE=true`.
 */
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AuthHeading, AuthLayout } from '@/layouts/AuthLayout';
import { useDocumentTitle } from '@/layouts/use-document-title';
import { ApiError } from '@/lib/api-error';
import type { DemoPersona } from '../auth-api';
import { useSession } from '../session-context';

export const isDemoBuild = () => import.meta.env.VITE_DEMO_MODE === 'true';

type Load =
  { status: 'loading' } | { status: 'ready'; personas: DemoPersona[] } | { status: 'failed' };

export function DemoSignIn() {
  useDocumentTitle('Explore the demo');
  const { enterDemo, demoPersonas } = useSession();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [entering, setEntering] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    demoPersonas().then(
      (personas) => {
        if (current) setLoad({ status: 'ready', personas });
      },
      () => {
        if (current) setLoad({ status: 'failed' });
      },
    );
    return () => {
      current = false;
    };
  }, [demoPersonas]);

  const enter = async (key: string) => {
    setEntering(key);
    setFailure(null);
    try {
      // A successful entry leaves the page through `PublicOnlyRoute`.
      await enterDemo(key);
    } catch (error) {
      setEntering(null);
      setFailure(
        error instanceof ApiError && error.code === 'RATE_LIMITED'
          ? 'Too many entries from this network. Wait a minute, then try again.'
          : 'The demo could not be opened. It may be starting up; try again in a moment.',
      );
    }
  };

  return (
    <AuthLayout>
      <AuthHeading
        title="Explore the demo"
        description="Choose a role to see the real application from that employee's point of view. No registration or password is needed."
      />
      <Alert tone="info" title="Synthetic data and simulated money">
        <p>
          Every customer, account, and amount is fictional. Changes you make are shared with other
          visitors and the demo resets itself regularly. Password, profile, employee, role, and
          settings changes are turned off.
        </p>
      </Alert>
      {failure ? (
        <Alert tone="danger" title="Could not open the demo" live>
          <p>{failure}</p>
        </Alert>
      ) : null}
      {load.status === 'loading' ? (
        <p role="status" className="text-fg-muted">
          Loading roles…
        </p>
      ) : null}
      {load.status === 'failed' ? (
        <Alert tone="danger" title="The demo is not available right now" live>
          <p>It may be waking up after a quiet period. Reload the page in about a minute.</p>
        </Alert>
      ) : null}
      {load.status === 'ready' ? (
        <ul className="flex list-none flex-col gap-3 p-0" aria-label="Demo roles">
          {load.personas.map((persona) => (
            <li key={persona.key} className="flex flex-col gap-2">
              <Button
                block
                variant={persona.key === 'manager' ? 'primary' : 'secondary'}
                loading={entering === persona.key}
                loadingText="Opening…"
                disabled={entering !== null && entering !== persona.key}
                onClick={() => {
                  void enter(persona.key);
                }}
                aria-describedby={`demo-${persona.key}`}
              >
                Explore as {persona.title}
              </Button>
              <p id={`demo-${persona.key}`} className="text-sm text-fg-muted">
                {persona.summary}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </AuthLayout>
  );
}

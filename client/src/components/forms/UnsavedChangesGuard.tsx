import { useEffect } from 'react';
import { useBlocker } from 'react-router';
import { DiscardChangesDialog } from '@/components/dialogs/DiscardChangesDialog';

/**
 * Asks before a dirty page form is left, by in-app navigation or by closing or
 * reloading the tab. Needs a React Router data router; only one guard can block at a
 * time. While `busy`, in-app navigation is refused without a question, because
 * discarding would not cancel the running request.
 */
export function UnsavedChangesGuard({ when, busy = false }: { when: boolean; busy?: boolean }) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      when &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );

  useEffect(() => {
    if (busy && blocker.state === 'blocked') blocker.reset();
  }, [busy, blocker]);

  useEffect(() => {
    if (!when) return undefined;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [when]);

  return (
    <DiscardChangesDialog
      open={!busy && blocker.state === 'blocked'}
      onKeepEditing={() => blocker.reset?.()}
      onDiscard={() => blocker.proceed?.()}
    />
  );
}

import type { ReactNode } from 'react';
import type { SessionController } from './session-controller';
import { SessionContext } from './session-context';

export interface SessionProviderProps {
  /** Created once, outside React (see `app/app-session.ts`). */
  controller: SessionController;
  children: ReactNode;
}

export function SessionProvider({ controller, children }: SessionProviderProps) {
  return <SessionContext value={controller}>{children}</SessionContext>;
}

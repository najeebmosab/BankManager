import type { ReactNode } from 'react';
import { Brand } from './Brand';
import { PRODUCT_NAME } from './shell-session';

/** A centered page without navigation, used when the shell itself cannot be shown. */
export function BareLayout({ children }: { children: ReactNode }) {
  return (
    <main
      id="main"
      className="flex min-h-dvh flex-col items-center justify-center px-4 py-6 text-center"
    >
      <div className="mb-4 flex items-center gap-3">
        <Brand name={PRODUCT_NAME} />
      </div>
      {children}
    </main>
  );
}

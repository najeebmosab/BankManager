import type { ReactNode } from 'react';

interface PageMessageProps {
  title: string;
  children: ReactNode;
}

/** Temporary page frame. The design system and shell arrive in Stage 03. */
export function PageMessage({ title, children }: PageMessageProps) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-3 p-4">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children}
    </main>
  );
}

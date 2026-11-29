import type { ReactNode } from 'react';

/** One labelled example block of the showcase. */
export function Demo({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-card border border-border bg-surface p-4 elevation-sm sm:p-5">
      <h2 className="mb-4">{title}</h2>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </section>
  );
}

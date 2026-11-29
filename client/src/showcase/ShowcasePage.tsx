import { type ComponentType, useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { cn } from '@/lib/utils';

/**
 * Development-only component showcase with synthetic fixtures. It is loaded through a
 * route that exists only in the development server, so it is absent from builds.
 *
 * Every file `sections/NN-name.tsx` with a default-exported component is a section.
 */
const modules = import.meta.glob<ComponentType>(['./sections/*.tsx', '!./sections/*.test.tsx'], {
  eager: true,
  import: 'default',
});

const sections = Object.entries(modules)
  .map(([file, Component]) => {
    const name = file.replace(/^.*\//, '').replace(/\.tsx$/, '');
    const id = name.replace(/^\d+-/, '');
    const words = id.replaceAll('-', ' ');
    return {
      id,
      order: name,
      title: words.charAt(0).toUpperCase() + words.slice(1),
      Component,
    };
  })
  .sort((a, b) => a.order.localeCompare(b.order));

export function Component() {
  const { section } = useParams();
  const current = sections.find((entry) => entry.id === section) ?? sections[0];

  useEffect(() => {
    document.title = `Showcase: ${current?.title ?? 'empty'} · BankManager`;
  }, [current]);

  return (
    <div className="min-h-dvh">
      <header className="border-b border-border bg-surface px-4 py-3 md:px-6">
        <p className="text-xs text-fg-muted">
          Development only · synthetic data · simulated actions
        </p>
        <nav aria-label="Showcase sections">
          <ul className="mt-2 flex flex-wrap gap-1">
            {sections.map((entry) => (
              <li key={entry.id}>
                <Link
                  to={`/showcase/${entry.id}`}
                  aria-current={entry.id === current?.id ? 'page' : undefined}
                  className={cn(
                    'inline-flex min-h-8 items-center rounded-control px-3 text-sm touch:min-h-11',
                    entry.id === current?.id
                      ? 'bg-primary-soft font-semibold text-primary-soft-text'
                      : 'text-fg-secondary hover:bg-neutral-soft',
                  )}
                >
                  {entry.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main className="@container/page mx-auto w-full max-w-(--layout-content-max) p-4 md:p-6 lg:p-8">
        {current ? (
          <>
            <h1 className="mb-4 md:mb-6">{current.title}</h1>
            <div className="flex flex-col gap-4 md:gap-6">
              <current.Component />
            </div>
          </>
        ) : (
          <h1>No showcase sections</h1>
        )}
      </main>
    </div>
  );
}

/**
 * Mounts the real client components in combinations the showcase does not offer, such
 * as a dialog opened from a row menu with a select, menu, tooltip, and toast above it.
 * It imports the same module instances the Vite development server serves to the page,
 * so it works only against the development server and changes no product file.
 */
import type { Page } from '@playwright/test';

type Props = Record<string, unknown> | null;
type Component = (props: never) => unknown;

interface ReactModule {
  default: {
    createElement: (type: unknown, props?: Props, ...children: unknown[]) => unknown;
    useState: <T>(initial: T) => [T, (value: T) => void];
  };
}

interface ReactDomModule {
  default: { createRoot: (node: Element) => { render: (element: unknown) => void } };
}

export async function mountOverlayHarness(page: Page): Promise<void> {
  await page.goto('/profile');
  await page.locator('h1').waitFor();
  await page.evaluate(async () => {
    const sources = await Promise.all(
      ['/src/main.tsx', '/src/showcase/sections/33-dialogs.tsx'].map(async (file) =>
        (await fetch(file)).text(),
      ),
    );
    const dependency = (name: string) => {
      for (const source of sources) {
        const found = new RegExp(`"(/node_modules/\\.vite/deps/${name}\\.js[^"]*)"`).exec(source);
        if (found?.[1]) return found[1];
      }
      throw new Error(`No development server URL for ${name}`);
    };
    const load = async (url: string) => {
      const loaded: unknown = await import(url);
      return loaded as Record<string, Component>;
    };

    const React = ((await import(dependency('react'))) as ReactModule).default;
    const ReactDom = ((await import(dependency('react-dom_client'))) as ReactDomModule).default;
    const dialog = await load('/src/components/ui/dialog.tsx');
    const layout = await load('/src/components/ui/dialog-layout.tsx');
    const menu = await load('/src/components/ui/dropdown-menu.tsx');
    const iconButton = await load('/src/components/ui/icon-button.tsx');
    const button = await load('/src/components/ui/button.tsx');
    const select = await load('/src/components/forms/SelectInput.tsx');
    const input = await load('/src/components/ui/input.tsx');
    const toast = await load('/src/components/ui/toast.tsx');
    const hooks = (await load('/src/hooks/use-toast.ts')) as unknown as {
      useToast: () => { toast: (value: { message: string; tone?: string }) => void };
    };
    const h = React.createElement;

    function Harness() {
      const [open, setOpen] = React.useState(false);
      const [rowGone, setRowGone] = React.useState(false);
      const [value, setValue] = React.useState('');
      const { toast: show } = hooks.useToast();
      return h(
        'div',
        { style: { padding: '1rem', display: 'flex', gap: '1rem' } },
        rowGone
          ? null
          : h(menu['ActionMenu'], {
              label: 'Actions for harness row',
              align: 'start',
              items: [
                {
                  id: 'edit',
                  label: 'Edit row',
                  onSelect: () => {
                    setOpen(true);
                  },
                },
              ],
            }),
        h(
          dialog['Dialog'],
          { open, onOpenChange: setOpen },
          h(
            dialog['DialogContent'],
            { size: 'md', 'aria-describedby': undefined },
            h(dialog['DialogHeader'], { title: 'Harness dialog' }),
            h(
              layout['DialogBody'],
              null,
              h(input['Input'], { 'aria-label': 'Harness name' }),
              h(select['SelectInput'], {
                'aria-label': 'Harness choice',
                placeholder: 'Choose',
                value,
                onValueChange: setValue,
                options: Array.from({ length: 30 }, (_, index) => ({
                  value: `v${index}`,
                  label: `Choice ${index + 1}`,
                })),
              }),
              h(menu['ActionMenu'], {
                label: 'Inner menu',
                align: 'start',
                items: [{ id: 'one', label: 'Inner item', onSelect: () => undefined }],
              }),
              h(iconButton['IconButton'], { label: 'Inner tooltip button' }, '?'),
              h(
                button['Button'],
                {
                  onClick: () => {
                    show({ message: 'Harness warning', tone: 'warning' });
                  },
                },
                'Show toast',
              ),
              h(
                button['Button'],
                {
                  onClick: () => {
                    setRowGone(true);
                  },
                },
                'Remove the row',
              ),
            ),
          ),
        ),
      );
    }

    const root = document.querySelector('#root');
    if (!root) throw new Error('No application root');
    // The application is replaced, so the harness is the only content of the page.
    const host = document.createElement('div');
    root.replaceWith(host);
    host.id = 'root';
    ReactDom.createRoot(host).render(
      h(
        toast['ToastProvider'],
        null,
        h('main', null, h('h1', null, 'Overlay harness'), h(Harness)),
      ),
    );
  });
  await page.getByRole('heading', { name: 'Overlay harness' }).waitFor();
}

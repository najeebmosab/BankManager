import { type Ref, useCallback, useState } from 'react';

/** Elements that are landmarks wherever they appear in this application. */
const LANDMARKS = [
  'main',
  'nav',
  'aside',
  'header',
  'footer',
  '[role="main"]',
  '[role="navigation"]',
  '[role="complementary"]',
  '[role="banner"]',
  '[role="contentinfo"]',
  '[role="region"][aria-label]',
  '[role="region"][aria-labelledby]',
  'section[aria-label]',
  'section[aria-labelledby]',
].join(',');

/**
 * - `menu`: takes focus, so it belongs to the dialog its trigger is in.
 * - `tooltip`: never takes focus and is read through the trigger's description. Inside a
 *   dialog it must stay out of it: removing it while Tab is moving focus makes the
 *   dialog's focus trap pull focus back to the dialog itself.
 */
export type PopupKind = 'menu' | 'tooltip';

/**
 * Where a popup belongs in the document: the outermost landmark around its trigger (or
 * the dialog, see `PopupKind`). A popup left at the end of `body` is outside every
 * landmark. The outermost one is used so that no scrolling or clipping box inside it
 * can cut the popup off. `undefined` means the end of `body`.
 */
export function findPopupContainer(
  trigger: Element | null,
  kind: PopupKind = 'menu',
): HTMLElement | undefined {
  if (!trigger?.isConnected) return undefined;
  const dialog = trigger.closest<HTMLElement>('[role="dialog"], [role="alertdialog"]');
  if (dialog) return kind === 'menu' ? dialog : undefined;

  let found: HTMLElement | undefined;
  for (let node = trigger.parentElement; node && node !== document.body;) {
    if (node.matches(LANDMARKS)) found = node;
    node = node.parentElement;
  }
  return found;
}

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') return ref(value);
  if (ref) ref.current = value;
  return undefined;
}

/** Remembers a popup's trigger and passes it on to the caller's own ref. */
export function useTriggerElement<T extends Element>(
  ref: Ref<T> | undefined,
  remember: (element: T) => void,
) {
  return useCallback(
    (element: T | null) => {
      if (element) remember(element);
      return assignRef(ref, element);
    },
    [ref, remember],
  );
}

/**
 * The container for the popup of the trigger last remembered. A detached trigger is
 * never forgotten on purpose: composed refs detach and attach again between renders,
 * and storing that would render without end.
 */
export function usePopupContainer(kind: PopupKind) {
  const [trigger, setTrigger] = useState<Element | null>(null);
  const remember = useCallback((element: Element | null) => {
    if (element) setTrigger(element);
  }, []);
  return { remember, container: findPopupContainer(trigger, kind) };
}

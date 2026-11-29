import type { MouseEvent } from 'react';

const INTERACTIVE =
  'a, button, input, select, textarea, label, summary, [role="menu"], [data-row-actions]';

/**
 * A pointer convenience: a plain click anywhere on a row follows its link. The link
 * itself stays the keyboard route. Controls, menus (including portalled ones), text
 * selection, and modified clicks are left alone.
 */
export function followRowLink(event: MouseEvent<HTMLTableRowElement>) {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const row = event.currentTarget;
  const { target } = event;
  // A portalled menu bubbles through React but is not inside the row in the document.
  if (!(target instanceof Element) || !row.contains(target)) return;
  if (target.closest(INTERACTIVE)) return;
  if (window.getSelection()?.toString()) return;
  row.querySelector<HTMLAnchorElement>('a[data-row-link]')?.click();
}

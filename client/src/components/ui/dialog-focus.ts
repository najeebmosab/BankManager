import { type FocusEvent, type MouseEvent, type RefObject, useRef } from 'react';

export interface DialogFocusOptions {
  /** Preferred element to focus on closing; defaults to whatever had focus on opening. */
  returnFocusRef?: RefObject<HTMLElement | null> | undefined;
  /** Used when the opener is gone or hidden. Defaults to the page `h1`. */
  fallbackFocusRef?: RefObject<HTMLElement | null> | undefined;
  /** Return `false` when something else takes focus, for example after a navigation. */
  shouldRestoreFocus?: (() => boolean) | undefined;
}

const FIRST_FIELD =
  '[data-dialog-body] :is([data-control], input:not([type="hidden"]), select, textarea)' +
  ':not(:disabled):not([readonly]):not([aria-hidden="true"])';

function focusInitial(content: HTMLElement): void {
  let target =
    content.querySelector<HTMLElement>('[data-autofocus]') ??
    content.querySelector<HTMLElement>(FIRST_FIELD);
  if (target?.getAttribute('role') === 'radio') {
    const group = target.closest('[role="radiogroup"]');
    target = group?.querySelector<HTMLElement>('[aria-checked="true"]') ?? target;
  }
  target ??= content.querySelector<HTMLElement>('[data-dialog-title]') ?? content;
  target.focus({ preventScroll: true });
}

/** A menu item disappears with its menu, so the menu button is the control to return to. */
function resolveOpener(active: Element | null): HTMLElement | null {
  if (!(active instanceof HTMLElement) || active === document.body) return null;
  const triggerId = active.closest('[role="menu"]')?.getAttribute('aria-labelledby');
  return (triggerId ? document.getElementById(triggerId) : null) ?? active;
}

function isAvailable(element: HTMLElement | null | undefined): element is HTMLElement {
  if (!element?.isConnected || element === document.body) return false;
  if (element.matches(':disabled') || element.closest('[hidden], [inert]')) return false;
  for (let node: Element | null = element; node; node = node.parentElement) {
    const style = window.getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
  }
  return true;
}

/** For a scrim: pressing on it would otherwise move focus to the page body. */
export function keepFocusInDialog(event: MouseEvent): void {
  if (event.target === event.currentTarget) event.preventDefault();
}

/**
 * The focus trap wraps around without scrolling, so a control reached by keyboard in a
 * scrolling dialog could stay out of view. Pointer focus never moves the content.
 */
export function revealKeyboardFocus(event: FocusEvent): void {
  const target: Element = event.target;
  if (target === event.currentTarget || !target.matches(':focus-visible')) return;
  if ('scrollIntoView' in target) target.scrollIntoView({ block: 'nearest' });
}

/**
 * Initial focus (first field, else the title) and focus return for a dialog. Radix
 * handles the trap, Escape, and the inert background.
 */
export function useDialogFocus(options: DialogFocusOptions) {
  const openerRef = useRef<HTMLElement | null>(null);

  const onOpenAutoFocus = (event: Event) => {
    event.preventDefault();
    const content = event.target;
    if (!(content instanceof HTMLElement)) return;
    const active = document.activeElement;
    if (!content.contains(active)) openerRef.current = resolveOpener(active);
    focusInitial(content);
  };

  const onCloseAutoFocus = (event: Event) => {
    event.preventDefault();
    // Still in the document: a development double mount, not a real close.
    if (event.target instanceof Node && event.target.isConnected) return;
    if (options.shouldRestoreFocus?.() === false) return;
    const opener = [options.returnFocusRef?.current, openerRef.current].find(isAvailable);
    if (opener) {
      opener.focus();
      return;
    }
    const preferred = options.fallbackFocusRef?.current;
    const fallback = isAvailable(preferred) ? preferred : document.querySelector('h1');
    if (!fallback) return;
    if (!fallback.hasAttribute('tabindex')) fallback.setAttribute('tabindex', '-1');
    fallback.focus();
  };

  return { onOpenAutoFocus, onCloseAutoFocus };
}

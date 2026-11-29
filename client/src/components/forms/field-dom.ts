export interface FieldTarget {
  name: string;
  /** Id of the control that an error summary link focuses. */
  controlId: string;
}

function findControl(wrapper: Element): HTMLElement | null {
  return (
    wrapper.querySelector<HTMLElement>('[data-control][aria-checked="true"]') ??
    wrapper.querySelector<HTMLElement>('[data-control]:not(:disabled)') ??
    wrapper.querySelector<HTMLElement>('[data-control]')
  );
}

/** The fields of a form in document order, which is the reading order of the problems. */
export function collectFields(root: Element | null): FieldTarget[] {
  return Array.from(root?.querySelectorAll('[data-field]') ?? []).flatMap((wrapper) => {
    const name = wrapper.getAttribute('data-field');
    const control = findControl(wrapper);
    return name && control ? [{ name, controlId: control.id }] : [];
  });
}

export function focusControl(controlId: string): void {
  const control = document.getElementById(controlId);
  if (!control) return;
  control.focus();
  // Focusing does not scroll a control that is already partly visible.
  if ('scrollIntoView' in control) control.scrollIntoView({ block: 'nearest' });
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** Reads the message of a (possibly nested) field from the React Hook Form errors. */
export function errorMessageAt(errors: unknown, name: string): string | undefined {
  let node = errors;
  for (const key of name.split('.')) {
    if (!isRecord(node)) return undefined;
    node = node[key];
  }
  return isRecord(node) && typeof node.message === 'string' ? node.message : undefined;
}

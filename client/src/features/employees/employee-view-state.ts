/**
 * Which employee the page shows over the list. Employee details are a dialog without an
 * address (D-09), so the identifier travels in the history entry's state, never in the
 * address; reading it accepts identifiers only.
 */
import { OBJECT_ID_PATTERN } from './employee-model';

export type EmployeeDialogKind = 'details' | 'edit' | 'role' | 'status';

export type EmployeeViewState = { view: string } | { activation: string };

/** EMP-D0 over the list. */
export const detailsState = (id: string): EmployeeViewState => ({ view: id });

/** EMP-02 instead of the list. */
export const activationState = (id: string): EmployeeViewState => ({ activation: id });

const asId = (value: unknown): string | undefined =>
  typeof value === 'string' && OBJECT_ID_PATTERN.test(value) ? value : undefined;

export function readViewState(state: unknown): {
  detailsId: string | undefined;
  activationId: string | undefined;
} {
  if (typeof state !== 'object' || state === null) {
    return { detailsId: undefined, activationId: undefined };
  }
  return {
    detailsId: 'view' in state ? asId(state.view) : undefined,
    activationId: 'activation' in state ? asId(state.activation) : undefined,
  };
}

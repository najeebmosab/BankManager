import { createContext, useContext } from 'react';

export type ToastTone = 'success' | 'info' | 'warning' | 'danger';

export interface ToastInput {
  /** A confirmation or notice. It never carries the only way to act. */
  message: string;
  /** Success and information leave after 6 seconds; warnings and errors stay. */
  tone?: ToastTone;
}

export interface ToastApi {
  /** Shows a toast and returns its id. */
  toast: (input: ToastInput) => string;
  dismiss: (id: string) => void;
  /** Removes every toast, for example when the signed-in employee leaves. */
  clear: () => void;
}

export const ToastContext = createContext<ToastApi | null>(null);

/** For components that can work without a provider. */
export function useOptionalToast(): ToastApi | null {
  return useContext(ToastContext);
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast must be used inside a ToastProvider.');
  return api;
}

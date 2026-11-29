import { createContext } from 'react';

export interface PopupContextValue {
  remember: (trigger: Element | null) => void;
  container: HTMLElement | undefined;
}

export const MenuPopupContext = createContext<PopupContextValue | null>(null);

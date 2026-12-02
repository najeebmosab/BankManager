import { useEffect } from 'react';
import { PRODUCT_NAME } from './shell-session';

/** The title of a page outside the shell, which sets the titles of its own pages. */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · ${PRODUCT_NAME}`;
  }, [title]);
}

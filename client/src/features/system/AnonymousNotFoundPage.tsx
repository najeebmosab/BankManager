import { BareLayout } from '@/layouts/BareLayout';
import { useDocumentTitle } from '@/layouts/use-document-title';
import { NotFoundPage } from './NotFoundPage';

/** SYS-404 for a visitor who is not signed in: no shell, and home is sign-in. */
export function AnonymousNotFoundPage() {
  useDocumentTitle('Page not found');
  return (
    <BareLayout>
      <NotFoundPage homePath="/login" />
    </BareLayout>
  );
}

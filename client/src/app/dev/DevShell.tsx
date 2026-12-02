/**
 * Development only (routes.tsx selects it only when `import.meta.env.DEV`). An address
 * with `?permissions=` opens the preview shell, which needs no session and no server;
 * every other address uses the real session. The preview stays until the next reload.
 */
import { type ReactNode, useState } from 'react';
import { useSearchParams } from 'react-router';
import { DevPreviewShell } from './DevPreviewShell';
import { PREVIEW_PARAMETER } from './preview-permissions';

export function DevShell({ children }: { children: ReactNode }) {
  const [searchParams] = useSearchParams();
  const requested = searchParams.has(PREVIEW_PARAMETER);
  const [preview, setPreview] = useState(requested);
  if (requested && !preview) setPreview(true);

  return preview ? <DevPreviewShell /> : children;
}

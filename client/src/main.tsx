import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppProviders } from '@/app/AppProviders';
import { createQueryClient } from '@/app/query-client';
import { routes } from '@/app/routes';
import { parseClientEnv } from '@/lib/env';
import {
  installGlobalErrorReporting,
  reportRouteError,
  rootErrorHandlers,
} from '@/lib/error-reporting';
import '@/styles/globals.css';

// First, so that a startup failure below is reported safely too.
installGlobalErrorReporting(window);

// Fail at startup, not on the first request, when the configuration is invalid.
parseClientEnv(import.meta.env);

const container = document.getElementById('root');
if (!container) throw new Error('The #root element is missing from index.html.');

const queryClient = createQueryClient();
const router = createBrowserRouter(routes);

createRoot(container, rootErrorHandlers).render(
  <StrictMode>
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} onError={reportRouteError} />
    </AppProviders>
  </StrictMode>,
);

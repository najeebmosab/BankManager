import type { RouteObject } from 'react-router';
import { DevelopmentLandingPage } from './DevelopmentLandingPage';
import { NotFoundPage } from './NotFoundPage';
import { RouteErrorPage } from './RouteErrorPage';

export const routes: RouteObject[] = [
  {
    path: '/',
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <DevelopmentLandingPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

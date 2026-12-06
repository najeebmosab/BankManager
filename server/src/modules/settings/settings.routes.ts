/** API-48 and API-49 (10 §12). Reading needs authentication only (BR-SET-02). */
import type { ApiRoute } from '../../middlewares/route-registry.js';
import { createSettingsController } from './settings.controller.js';
import type { SettingsService } from './settings.service.js';

export function settingsRoutes(settings: SettingsService): ApiRoute[] {
  const controller = createSettingsController(settings);
  return [
    {
      method: 'get',
      path: '/settings',
      access: { kind: 'authenticated' },
      handlers: [controller.get],
    },
    {
      method: 'patch',
      path: '/settings',
      access: { kind: 'permissions', permissions: ['settings.manage'] },
      handlers: [controller.update],
    },
  ];
}

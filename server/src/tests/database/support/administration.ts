/**
 * Stage 05 helpers: signed-in actors with chosen permissions, the protected role, and
 * Bearer requests to the administration endpoints. All data is synthetic.
 */
import { expect } from 'vitest';
import request, { type Response } from 'supertest';
import { PERMISSION_KEYS, type PermissionKey } from '../../../modules/roles/permission-catalog.js';
import { errorOf } from '../../support/auth-requests.js';
import type { AuthApp, authData } from './auth.js';
import { type ObjectId, protectedRoleDocument } from './fixtures.js';

type Data = ReturnType<typeof authData>;
type Method = 'get' | 'post' | 'patch' | 'delete';

export function administrationTools(data: Data, app: () => AuthApp) {
  return {
    /** The protected role with all 26 keys. Call once per test, after `reset`. */
    async protectedRole() {
      const role = protectedRoleDocument({ permissionIds: data.ids(PERMISSION_KEYS) });
      await data.raw('roles').insertOne(role);
      return role;
    },

    /** An active, activated employee of `roleId`, signed in. */
    async actor(roleId: ObjectId, changes: Record<string, unknown> = {}) {
      const employee = await data.employee(app(), { roleId, ...changes });
      const { accessToken, sessionId } = await app().signIn(employee.email);
      return { employee, id: employee._id.toString(), token: accessToken, sessionId };
    },

    /** A signed-in employee with a new custom role of exactly these keys. */
    async actorWith(keys: readonly PermissionKey[]) {
      const role = await data.role(keys);
      return { role, ...(await this.actor(role._id)) };
    },

    /** Every response of these suites is scanned for secret fields (T-SEC-27). */
    async call(method: Method, path: string, token: string, body?: object): Promise<Response> {
      const call = request(app().server)
        [method](`/api/v1${path}`)
        .set('Authorization', `Bearer ${token}`);
      const response = await (body === undefined ? call : call.send(body));
      expect(response.text, `${method.toUpperCase()} ${path}`).not.toMatch(SECRET_FIELDS);
      return response;
    },

    /** `OK` for a 2xx answer, otherwise the error code. */
    async code(method: Method, path: string, token: string, body?: object): Promise<string> {
      const response = await this.call(method, path, token, body);
      return response.status < 300 ? 'OK' : errorOf(response).code;
    },
  };
}

/** Every key, in catalog order. */
export const ALL_KEYS: readonly PermissionKey[] = PERMISSION_KEYS;

/** Fields that no response may contain (T-SEC-27). */
export const SECRET_FIELDS =
  /passwordHash|credentialToken|tokenHash|"token"|refreshToken|"version"|guardVersion|permissionIds/;

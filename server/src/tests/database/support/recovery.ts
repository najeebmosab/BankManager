/** Requests and readers shared by the account and recovery database tests. */
import request from 'supertest';
import type { CredentialPurpose } from '../../../modules/auth/credential-token.js';
import type { AuthDependencies } from '../../../modules/auth/dependencies.js';
import { deactivateEmployeeAccess } from '../../../modules/employees/employee.deactivation.js';
import { odm } from '../../../shared/odm.js';
import { runInTransaction } from '../../../shared/transaction-runner.js';
import { TEST_ORIGIN } from '../../test-app.js';
import type { AuthApp } from './auth.js';
import type { ObjectId } from './fixtures.js';

export const NEW_PASSWORD = 'Seven quiet rivers cross the valley';
export const OTHER_PASSWORD = 'An orange kettle sings before sunrise';

export function accountRequests(app: () => AuthApp) {
  const post = (path: string, body: object, accessToken?: string) => {
    // A browser sends the client's origin; the public routes require it.
    const call = request(app().server).post(`/api/v1/auth/${path}`).set('Origin', TEST_ORIGIN);
    if (accessToken !== undefined) void call.set('Authorization', `Bearer ${accessToken}`);
    return call.send(body);
  };
  return {
    forgot: (email: string) => post('forgot-password', { email }),
    reset: (token: string, newPassword = NEW_PASSWORD) =>
      post('reset-password', { token, newPassword }),
    change: (accessToken: string, currentPassword: string, newPassword = NEW_PASSWORD) =>
      post('change-password', { currentPassword, newPassword }, accessToken),
    post,
    me: (accessToken: string) => app().client.get('/auth/me', accessToken),
    patchMe: (accessToken: string, body: object) =>
      request(app().server)
        .patch('/api/v1/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .send(body),
    /** Waits for the work behind accepted recovery requests. */
    async settled(): Promise<void> {
      if (!(await app().auth.tasks.settle(10_000))) throw new Error('Work is still pending.');
    },
    /** Asks for a message and returns the token that it carries. */
    async requestToken(email: string, purpose: CredentialPurpose): Promise<string> {
      const before = app().sentMail.length;
      const response = await this.forgot(email);
      if (response.status !== 202) throw new Error(`Answered ${String(response.status)}.`);
      await this.settled();
      const message = app().sentMail[before];
      if (message?.purpose !== purpose || app().sentMail.length !== before + 1) {
        throw new Error('The expected message was not sent.');
      }
      return message.token;
    },
    deactivate: (employeeId: ObjectId, version: number, auth: AuthDependencies = app().auth) =>
      runInTransaction(odm.connection, (session) =>
        deactivateEmployeeAccess(employeeId, version, auth.now(), session),
      ),
  };
}

export const pause = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

/** Who is making a request, loaded from the database for each one. */
import type { Response } from 'express';
import type { Types } from 'mongoose';
import { type Employee, EmployeeModel } from '../employees/employee.model.js';
import type { PermissionKey } from '../roles/permission-catalog.js';
import { readRoleAuthority, type RoleAuthority } from '../roles/role.authority-reader.js';
import type { AccessTokenSubject } from './access-token.js';
import type { EndedSessions } from './ended-sessions.js';
import { isSessionUsable, SessionModel } from './session.model.js';

export interface AuthenticatedActor {
  readonly sessionId: string;
  /** As stored, without the password hash or pending token. */
  readonly employee: Employee & { readonly _id: Types.ObjectId };
  readonly authority: RoleAuthority;
  readonly permissions: ReadonlySet<PermissionKey>;
}

/** Only an active, activated employee may sign in or use a session (BR-AUTH-01). */
export function mayUseSessions(employee: Pick<Employee, 'status' | 'activatedAt'>): boolean {
  return employee.status === 'active' && employee.activatedAt !== null;
}

/**
 * `undefined` when the session is missing, revoked, expired, or belongs to another
 * employee, or when the employee may not use it. A session already known to have
 * ended is refused without reading anything.
 */
export async function loadActor(
  subject: AccessTokenSubject,
  now: Date,
  ended: EndedSessions,
): Promise<AuthenticatedActor | undefined> {
  if (ended.has(subject, now)) return undefined;
  const { employeeId, sessionId } = subject;
  const session = await SessionModel.findById(sessionId).lean();
  if (
    session === null ||
    session.employeeId.toString() !== employeeId ||
    !isSessionUsable(session, now)
  ) {
    // None of these can become usable again. An employee's state can, so it is not kept.
    ended.add(subject, now);
    return undefined;
  }
  const employee = await EmployeeModel.findById(session.employeeId).lean();
  if (employee === null || !mayUseSessions(employee)) return undefined;
  const authority = await readRoleAuthority(employee.roleId);
  return { sessionId, employee, authority, permissions: new Set(authority.permissions) };
}

/** For handlers behind `authenticate`. Anything else is a programming error. */
export function requireActor(res: Response): AuthenticatedActor {
  const { actor } = res.locals;
  if (actor === undefined) throw new Error('The route has no authenticated employee.');
  return actor;
}

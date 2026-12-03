/**
 * Employee administration (API-28 to 33; BR-EMP, BR-RBAC-03 to 07). Every mutation runs
 * in one transaction: the administration guard first, then the actor, the target, and
 * the roles read again, the authority policy, conditional writes, and the audit entry
 * (08 §7, 11 §8). This service is the one owner of deactivation (R2-6).
 */
import type { ClientSession, Types } from 'mongoose';
import { describeDatabaseError, duplicateKeyFields } from '../../shared/database-errors.js';
import { AppError } from '../../shared/errors.js';
import {
  IdentifierGenerationError,
  runTransactionWithIdentifier,
} from '../../shared/identifiers.js';
import { escapeRegExp, type Pagination, paginationOf } from '../../shared/list-query.js';
import type { Logger } from '../../shared/logger.js';
import { odm, Types as ObjectIds } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { type AuditFieldChange, writeAudit } from '../audit-logs/audit-writer.js';
import { CREDENTIAL_TOKEN_MS, generateCredentialToken } from '../auth/credential-token.js';
import type { AuthDependencies } from '../auth/dependencies.js';
import { MailError } from '../auth/file-mail.js';
import type { AuthenticatedActor } from '../auth/identity.js';
import type { CredentialMail } from '../auth/mail.js';
import { systemCode } from '../auth/recovery.service.js';
import {
  assertAnotherAdministratorRemains,
  beginAdministration,
  enforce,
  readActorAuthority,
  roleNotFound,
} from '../roles/administration.js';
import {
  canAssignRole,
  canChangeEmployeeStatus,
  canCreateEmployee,
  canEditEmployee,
} from '../roles/authority.js';
import { touchRole } from '../roles/role.coordination.js';
import { readAllRoles, readRole, type StoredRole } from '../roles/role.grants.js';
import { deactivateEmployeeAccess } from './employee.deactivation.js';
import { type EmployeeDto, toEmployeeDto } from './employee.dto.js';
import { type Employee, EmployeeModel } from './employee.model.js';
import type {
  CreateEmployeeInput,
  EmployeeListQuery,
  UpdateEmployeeInput,
} from './employee.schemas.js';

export const employeeNotFound = () =>
  new AppError(404, 'EMPLOYEE_NOT_FOUND', 'The employee does not exist.');

const invalidStatusTransition = () =>
  new AppError(409, 'INVALID_STATUS_TRANSITION', 'The employee already has this status.');

const duplicateEmail = () =>
  new AppError(409, 'DUPLICATE_EMAIL', 'An employee with this email already exists.');

const identifierFailed = () =>
  new AppError(500, 'IDENTIFIER_GENERATION_FAILED', 'An employee number could not be generated.');

/** The guard serializes administrative changes; a lost conditional write is a defect. */
const unexpectedChange = () => new Error('The employee changed unexpectedly.');

const PROFILE_FIELDS = ['firstName', 'lastName', 'phone'] as const;
const SEARCH_FIELDS = ['employeeNumber', 'firstName', 'lastName', 'email'] as const;

const SORTS = {
  createdAt: ['createdAt'],
  lastName: ['lastName', 'firstName'],
  employeeNumber: ['employeeNumber'],
} as const;

/** The employee as administration reads it: never the password hash or token. */
async function readEmployee(employeeId: Types.ObjectId, session: ClientSession | null = null) {
  return EmployeeModel.findById(employeeId).session(session).lean();
}

/** The role of a stored employee; an employee always has one (BR-EMP-01). */
function roleOf(roles: ReadonlyMap<string, StoredRole>, roleId: Types.ObjectId): StoredRole {
  const role = roles.get(roleId.toString());
  if (role === undefined) throw new Error('The employee role is missing.');
  return role;
}

async function requireRole(roleId: Types.ObjectId, session: ClientSession) {
  const role = await readRole(roleId, session);
  if (role === null) throw new Error('The employee role is missing.');
  return role;
}

/**
 * Employees and roles are read separately. An employee moved to another role whose old
 * role is then deleted between the two reads is read again, a bounded number of times
 * (G3-1); a role still missing after that is an integrity fault.
 */
const ROLE_READ_ATTEMPTS = 3;

const isCountedAdministrator = (employee: Pick<Employee, 'status' | 'activatedAt'>) =>
  employee.status === 'active' && employee.activatedAt !== null;

export interface EmployeePage {
  readonly data: EmployeeDto[];
  readonly pagination: Pagination;
}

export function createEmployeeService(
  { now, mail, tasks }: Pick<AuthDependencies, 'now' | 'mail' | 'tasks'>,
  logger: Logger,
) {
  /** The committed employee, presented for the requesting actor. */
  async function present(employeeId: Types.ObjectId, requester: AuthenticatedActor) {
    for (let attempt = 1; ; attempt += 1) {
      const employee = await readEmployee(employeeId);
      if (employee === null) throw employeeNotFound();
      const role = await readRole(employee.roleId);
      if (role !== null) return toEmployeeDto(employee, role, await readActorAuthority(requester));
      if (attempt === ROLE_READ_ATTEMPTS) throw new Error('The employee role is missing.');
    }
  }

  /** After the commit only, and never awaited by the response. */
  function sendActivation(message: CredentialMail, requestId: string): void {
    tasks.run(
      () => mail.send(message),
      (error) => {
        const mailFailure = error instanceof MailError ? error : undefined;
        logger.error('an activation message could not be sent', {
          requestId,
          error: describeDatabaseError(error).name,
          code: mailFailure ? systemCode(mailFailure.cause) : undefined,
          reason: mailFailure?.message,
        });
      },
    );
  }

  return {
    /** API-28. */
    async list(requester: AuthenticatedActor, query: EmployeeListQuery): Promise<EmployeePage> {
      const filter: Record<string, unknown> = {};
      if (query.status !== undefined) filter['status'] = query.status;
      if (query.roleId !== undefined) filter['roleId'] = new ObjectIds.ObjectId(query.roleId);
      if (query.search !== undefined) {
        // Validated, bounded, and escaped: each operator is marked as the server's own.
        const pattern = escapeRegExp(query.search);
        filter['$or'] = SEARCH_FIELDS.map((field) => ({
          [field]: odm.trusted({ $regex: pattern, $options: 'i' }),
        }));
      }
      const trusted = filter;
      const sortField = query.sort ?? 'createdAt';
      const direction =
        (query.order ?? (sortField === 'createdAt' ? 'desc' : 'asc')) === 'asc' ? 1 : -1;
      const sort: Record<string, 1 | -1> = {};
      for (const field of SORTS[sortField]) sort[field] = direction;
      sort['_id'] = direction;

      for (let attempt = 1; ; attempt += 1) {
        const totalItems = await EmployeeModel.countDocuments(trusted);
        const employees = await EmployeeModel.find(trusted)
          .sort(sort)
          .skip((query.page - 1) * query.pageSize)
          .limit(query.pageSize)
          .lean();
        const roles = await readAllRoles();
        const complete = employees.every(({ roleId }) => roles.has(roleId.toString()));
        if (!complete && attempt < ROLE_READ_ATTEMPTS) continue;
        const actor = await readActorAuthority(requester);
        return {
          data: employees.map((employee) =>
            toEmployeeDto(employee, roleOf(roles, employee.roleId), actor),
          ),
          pagination: paginationOf(query, totalItems),
        };
      }
    },

    /** API-29. */
    get(requester: AuthenticatedActor, employeeId: Types.ObjectId): Promise<EmployeeDto> {
      return present(employeeId, requester);
    },

    /**
     * API-30: an active, not yet activated employee with an activation token (BR-EMP-02,
     * BR-AUTH-07). The link is mailed after the commit, only to the new address.
     */
    async create(
      requester: AuthenticatedActor,
      input: CreateEmployeeInput,
      requestId: string,
    ): Promise<EmployeeDto> {
      const roleId = new ObjectIds.ObjectId(input.roleId);
      const created = await runTransactionWithIdentifier(
        odm.connection,
        'EMP',
        async (session, employeeNumber) => {
          const at = now();
          const actor = await beginAdministration(
            requester,
            ['employees.create', 'employees.assignRole'],
            at,
            session,
          );
          const role = await readRole(roleId, session);
          if (role === null) throw roleNotFound();
          enforce(canCreateEmployee(actor, role));
          // Conflicts with a concurrent deletion of the role (BR-CON-05).
          if (!(await touchRole(roleId, session))) throw roleNotFound();

          const { token, hash } = generateCredentialToken();
          const expiresAt = new Date(at.getTime() + CREDENTIAL_TOKEN_MS.activation);
          const [employee] = await EmployeeModel.create(
            [
              {
                employeeNumber,
                firstName: input.firstName,
                lastName: input.lastName,
                email: input.email,
                phone: input.phone,
                roleId,
                status: 'active',
                credentialToken: {
                  tokenHash: hash,
                  purpose: 'activation',
                  expiresAt,
                  issuedAt: at,
                  issuedBy: new ObjectIds.ObjectId(actor.employeeId),
                },
              },
            ],
            { session },
          );
          if (employee === undefined) throw new Error('The employee was not created.');
          await writeAudit(
            {
              action: 'employee.created',
              actorId: actor.employeeId,
              entityId: employee._id,
              changes: {
                firstName: { to: input.firstName },
                lastName: { to: input.lastName },
                status: { to: 'active' },
                roleId: { to: roleId },
                email: { to: input.email },
                phone: { to: input.phone },
              },
              requestId,
            },
            session,
          );
          const message: CredentialMail = {
            purpose: 'activation',
            to: input.email,
            token,
            expiresAt,
          };
          return { employeeId: employee._id, message };
        },
      ).catch((error: unknown) => {
        if (error instanceof IdentifierGenerationError) throw identifierFailed();
        const fields = duplicateKeyFields(error);
        if (fields?.length === 1 && fields[0] === 'email') throw duplicateEmail();
        throw error;
      });
      sendActivation(created.message, requestId);
      return present(created.employeeId, requester);
    },

    /** API-31: name and phone. The actor may edit their own (Q-03); never the email. */
    async update(
      requester: AuthenticatedActor,
      employeeId: Types.ObjectId,
      input: UpdateEmployeeInput,
      requestId: string,
    ): Promise<EmployeeDto> {
      await runInTransaction(odm.connection, async (session) => {
        const actor = await beginAdministration(requester, ['employees.update'], now(), session);
        const target = await readEmployee(employeeId, session);
        if (target === null) throw employeeNotFound();
        const role = await requireRole(target.roleId, session);
        enforce(canEditEmployee(actor, { employeeId: target._id.toString(), role }));

        const changes: Record<string, AuditFieldChange> = {};
        const update: Partial<Record<(typeof PROFILE_FIELDS)[number], string>> = {};
        for (const field of PROFILE_FIELDS) {
          const value = input[field];
          if (value === undefined || value === target[field]) continue;
          changes[field] = { from: target[field], to: value };
          update[field] = value;
        }
        // An unchanged request writes nothing and audits nothing.
        if (Object.keys(update).length === 0) return;
        // BR-EMP-03: the administrative change increments the employee version.
        const result = await EmployeeModel.updateOne(
          { _id: employeeId, version: target.version, roleId: target.roleId },
          { $set: update, $inc: { version: 1 } },
          { session },
        );
        if (result.matchedCount !== 1) throw unexpectedChange();
        await writeAudit(
          {
            action: 'employee.updated',
            actorId: actor.employeeId,
            entityId: employeeId,
            changes,
            requestId,
          },
          session,
        );
      });
      return present(employeeId, requester);
    },

    /**
     * API-32 (BR-EMP-06, 09, BR-RBAC-06). Deactivation ends every session and removes
     * any pending token in the same transaction.
     */
    async changeStatus(
      requester: AuthenticatedActor,
      employeeId: Types.ObjectId,
      status: Employee['status'],
      requestId: string,
    ): Promise<EmployeeDto> {
      await runInTransaction(odm.connection, async (session) => {
        const at = now();
        const actor = await beginAdministration(requester, ['employees.manageStatus'], at, session);
        const target = await readEmployee(employeeId, session);
        if (target === null) throw employeeNotFound();
        const role = await requireRole(target.roleId, session);
        enforce(canChangeEmployeeStatus(actor, { employeeId: target._id.toString(), role }));
        if (target.status === status) throw invalidStatusTransition();

        if (status === 'inactive') {
          if (role.isProtected && isCountedAdministrator(target)) {
            await assertAnotherAdministratorRemains(target._id, role._id, session);
          }
          if (!(await deactivateEmployeeAccess(target._id, target.version, at, session))) {
            throw unexpectedChange();
          }
        } else {
          const result = await EmployeeModel.updateOne(
            { _id: employeeId, version: target.version, status: 'inactive' },
            { $set: { status: 'active' }, $inc: { version: 1 } },
            { session },
          );
          if (result.matchedCount !== 1) throw unexpectedChange();
        }
        await writeAudit(
          {
            action: 'employee.status_changed',
            actorId: actor.employeeId,
            entityId: employeeId,
            changes: { status: { from: target.status, to: status } },
            requestId,
          },
          session,
        );
      });
      return present(employeeId, requester);
    },

    /** API-33 (BR-EMP-03, 04, BR-RBAC-03, 06, BR-CON-05). */
    async assignRole(
      requester: AuthenticatedActor,
      employeeId: Types.ObjectId,
      nextRoleId: Types.ObjectId,
      requestId: string,
    ): Promise<EmployeeDto> {
      await runInTransaction(odm.connection, async (session) => {
        const actor = await beginAdministration(
          requester,
          ['employees.assignRole'],
          now(),
          session,
        );
        const target = await readEmployee(employeeId, session);
        if (target === null) throw employeeNotFound();
        const current = await requireRole(target.roleId, session);
        const next = await readRole(nextRoleId, session);
        if (next === null) throw roleNotFound();
        enforce(canAssignRole(actor, { employeeId: target._id.toString(), role: current }, next));
        // The same role: nothing to write or audit.
        if (current._id.equals(next._id)) return;

        if (current.isProtected && !next.isProtected && isCountedAdministrator(target)) {
          await assertAnotherAdministratorRemains(target._id, current._id, session);
        }
        // Conflicts with a concurrent deletion of the new role (BR-CON-05).
        if (!(await touchRole(next._id, session))) throw roleNotFound();
        const result = await EmployeeModel.updateOne(
          { _id: employeeId, version: target.version, roleId: current._id },
          { $set: { roleId: next._id }, $inc: { version: 1 } },
          { session },
        );
        if (result.matchedCount !== 1) throw unexpectedChange();
        await writeAudit(
          {
            action: 'employee.role_changed',
            actorId: actor.employeeId,
            entityId: employeeId,
            changes: { roleId: { from: current._id, to: next._id } },
            requestId,
          },
          session,
        );
      });
      return present(employeeId, requester);
    },
  };
}

export type EmployeeService = ReturnType<typeof createEmployeeService>;

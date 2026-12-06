import { refreshFigures } from '@/features/dashboard/dashboard-keys';
/**
 * API-28 to API-34 through the session's client. Query keys hold list parameters and
 * record identifiers only, never a name, email, or phone of a record.
 */
import {
  keepPreviousData,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { z } from 'zod';
import type { SortOrder } from '@/components/data-table/data-table-features';
import { useApiClient } from '@/features/auth/session-context';
import { pageSchema } from '@/lib/api-client';
import {
  assignableRoleSchema,
  type Employee,
  type EmployeeSortField,
  employeeSchema,
  type EmployeeStatus,
} from './employee-model';

export interface EmployeeListParams {
  page: number;
  pageSize: number;
  sort: EmployeeSortField;
  order: SortOrder;
  search: string;
  status?: EmployeeStatus | undefined;
  roleId?: string | undefined;
}

export const employeeKeys = {
  all: ['employees'] as const,
  list: (params: EmployeeListParams) => ['employees', 'list', params] as const,
  detail: (id: string) => ['employees', 'detail', id] as const,
};

/** Under the roles key, so that any role change refreshes it. */
export const assignableRolesKey = ['roles', 'assignable'] as const;

const employeePageSchema = pageSchema(employeeSchema);
const assignableRolesSchema = z.array(assignableRoleSchema);

export function employeeListPath(params: EmployeeListParams): `/${string}` {
  const query = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    sort: params.sort,
    order: params.order,
  });
  if (params.search.trim() !== '') query.set('search', params.search.trim());
  if (params.status) query.set('status', params.status);
  if (params.roleId) query.set('roleId', params.roleId);
  return `/employees?${query.toString()}`;
}

const employeePath = (id: string): `/${string}` => `/employees/${encodeURIComponent(id)}`;

export function useEmployeeList(params: EmployeeListParams, options: { enabled?: boolean } = {}) {
  const api = useApiClient();
  return useQuery({
    queryKey: employeeKeys.list(params),
    queryFn: ({ signal }) =>
      // The whole envelope, so the table shows the server's totals (P5-01).
      api.request(employeeListPath(params), { schema: employeePageSchema, envelope: true, signal }),
    // Filter changes keep the previous rows, marked as updating (05, section 6).
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
  });
}

export function useEmployee(id: string, initial?: Employee) {
  const api = useApiClient();
  return useQuery({
    queryKey: employeeKeys.detail(id),
    queryFn: ({ signal }) => api.request(employeePath(id), { schema: employeeSchema, signal }),
    ...(initial ? { placeholderData: initial } : {}),
  });
}

/** API-34 assignable mode: only roles the actor may assign (BR-RBAC-07). */
export function useAssignableRoles() {
  const api = useApiClient();
  return useQuery({
    queryKey: assignableRolesKey,
    queryFn: ({ signal }) =>
      api.request('/roles?assignable=true', { schema: assignableRolesSchema, signal }),
  });
}

export type AssignableRolesQuery = ReturnType<typeof useAssignableRoles>;

/** Employees and roles are refreshed after every attempt, whatever its outcome. */
export function refreshAdministration(queryClient: QueryClient): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: employeeKeys.all }),
    queryClient.invalidateQueries({ queryKey: ['roles'] }),
    // Employee names appear in the employee report and recent transactions (review S9-F-L5).
    refreshFigures(queryClient),
  ]).then(() => undefined);
}

export interface CreateEmployeeBody {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  roleId: string;
}

export type UpdateEmployeeBody = Partial<
  Pick<CreateEmployeeBody, 'firstName' | 'lastName' | 'phone'>
>;

type EmployeeChange =
  | { kind: 'create'; body: CreateEmployeeBody }
  | { kind: 'update'; id: string; body: UpdateEmployeeBody }
  | { kind: 'status'; id: string; status: EmployeeStatus }
  | { kind: 'role'; id: string; roleId: string };

/** API-30 to API-33. Never retried (query client default). */
export function useEmployeeChange() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: EmployeeChange): Promise<Employee> => {
      switch (change.kind) {
        case 'create':
          return api.request('/employees', {
            schema: employeeSchema,
            method: 'POST',
            body: change.body,
          });
        case 'update':
          return api.request(employeePath(change.id), {
            schema: employeeSchema,
            method: 'PATCH',
            body: change.body,
          });
        case 'status':
          return api.request(`${employeePath(change.id)}/status`, {
            schema: employeeSchema,
            method: 'PATCH',
            body: { status: change.status },
          });
        case 'role':
          return api.request(`${employeePath(change.id)}/role`, {
            schema: employeeSchema,
            method: 'PATCH',
            body: { roleId: change.roleId },
          });
      }
    },
    onSuccess: (employee) => {
      queryClient.setQueryData(employeeKeys.detail(employee.id), employee);
    },
    // Not awaited: the dialog answers as soon as the server did.
    onSettled: () => {
      void refreshAdministration(queryClient);
    },
  });
}

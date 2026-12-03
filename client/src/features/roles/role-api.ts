/**
 * API-34 to API-39 through the session's client. Query keys hold list parameters and
 * record identifiers only.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type { SortOrder } from '@/components/data-table/data-table-features';
import { useApiClient } from '@/features/auth/session-context';
import { pageSchema } from '@/lib/api-client';
import { refreshAdministration } from '@/features/employees/employee-api';
import type { PermissionKey } from '@/lib/permissions';
import { permissionSchema, type Role, roleSchema, type RoleSortField } from './role-model';

export interface RoleListParams {
  page: number;
  pageSize: number;
  sort: RoleSortField;
  order: SortOrder;
  search: string;
}

/** The largest page the API serves (10, section 1.2): the matrix and the role filter. */
export const ALL_ROLES_PAGE_SIZE = 100;

export const roleKeys = {
  all: ['roles'] as const,
  list: (params: RoleListParams) => ['roles', 'list', params] as const,
  detail: (id: string) => ['roles', 'detail', id] as const,
  catalog: ['roles', 'permissions'] as const,
  everything: ['roles', 'all'] as const,
};

const roleListSchema = z.array(roleSchema);
const rolePageSchema = pageSchema(roleSchema);
const catalogSchema = z.array(permissionSchema);
const emptySchema = z.object({});

export function roleListPath(params: RoleListParams): `/${string}` {
  const query = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    sort: params.sort,
    order: params.order,
  });
  if (params.search.trim() !== '') query.set('search', params.search.trim());
  return `/roles?${query.toString()}`;
}

const rolePath = (id: string): `/${string}` => `/roles/${encodeURIComponent(id)}`;

export function useRoleList(params: RoleListParams) {
  const api = useApiClient();
  return useQuery({
    queryKey: roleKeys.list(params),
    // The whole envelope, so the table shows the server's totals (P5-01).
    queryFn: ({ signal }) =>
      api.request(roleListPath(params), { schema: rolePageSchema, envelope: true, signal }),
    placeholderData: keepPreviousData,
  });
}

/** The first 100 roles by name: role filter options and the permission matrix. */
export function useAllRoles(enabled = true) {
  const api = useApiClient();
  return useQuery({
    queryKey: roleKeys.everything,
    queryFn: ({ signal }) =>
      api.request(
        roleListPath({
          page: 1,
          pageSize: ALL_ROLES_PAGE_SIZE,
          sort: 'name',
          order: 'asc',
          search: '',
        }),
        { schema: roleListSchema, signal },
      ),
    enabled,
  });
}

export function useRole(id: string) {
  const api = useApiClient();
  return useQuery({
    queryKey: roleKeys.detail(id),
    queryFn: ({ signal }) => api.request(rolePath(id), { schema: roleSchema, signal }),
  });
}

/** API-35: the 26 permissions, in catalogue order. It changes only with a release. */
export function usePermissionCatalog(enabled = true) {
  const api = useApiClient();
  return useQuery({
    queryKey: roleKeys.catalog,
    queryFn: ({ signal }) => api.request('/roles/permissions', { schema: catalogSchema, signal }),
    staleTime: Infinity,
    enabled,
  });
}

export interface RoleBody {
  name: string;
  description: string;
  permissionKeys: PermissionKey[];
}

type RoleChange =
  | { kind: 'create'; body: RoleBody }
  | { kind: 'update'; id: string; body: Partial<RoleBody> }
  | { kind: 'delete'; id: string };

/** API-37 to API-39. Never retried (query client default). */
export function useRoleChange() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (change: RoleChange): Promise<Role | null> => {
      switch (change.kind) {
        case 'create':
          return api.request('/roles', { schema: roleSchema, method: 'POST', body: change.body });
        case 'update':
          return api.request(rolePath(change.id), {
            schema: roleSchema,
            method: 'PATCH',
            body: change.body,
          });
        case 'delete':
          await api.request(rolePath(change.id), { schema: emptySchema, method: 'DELETE' });
          return null;
      }
    },
    onSuccess: (role, change) => {
      if (role) queryClient.setQueryData(roleKeys.detail(role.id), role);
      if (change.kind === 'delete')
        queryClient.removeQueries({ queryKey: roleKeys.detail(change.id) });
    },
    // Not awaited: the dialog answers as soon as the server did.
    onSettled: () => {
      void refreshAdministration(queryClient);
    },
  });
}

import { Ban, Eye, Pencil, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { DataTable } from '@/components/data-table/DataTable';
import { FilterBar } from '@/components/data-table/FilterBar';
import type { ListParamsConfig } from '@/components/data-table/list-params';
import { useListSearchParams } from '@/components/data-table/use-list-search-params';
import type { MenuItem } from '@/components/ui/dropdown-menu-items';
import { PageHeader } from '@/layouts/PageHeader';
import { ApiError } from '@/lib/api-error';
import { useCan } from '@/lib/permissions';
import { useRoleList } from './role-api';
import { roleColumns } from './role-columns';
import {
  allowsRole,
  employeesText,
  type Role,
  ROLE_SORT_FIELDS,
  type RoleSortField,
} from './role-model';
import type { RoleDialogActions } from './RolesPage';

const ROLE_LIST: ListParamsConfig<RoleSortField, Record<string, never>> = {
  sortFields: ROLE_SORT_FIELDS,
  defaultSort: { field: 'name', order: 'asc' },
  search: 'url',
  filters: {},
};

const detailsLink = (role: Role) => `/roles?role=${encodeURIComponent(role.id)}`;

export interface RoleListProps {
  tabs: ReactNode;
  createButton: ReactNode;
  actions: RoleDialogActions;
}

/** ROL-01. Actions follow `allowedActions`; the server decides. */
export function RoleList({ tabs, createButton, actions }: RoleListProps) {
  const can = useCan();
  const list = useListSearchParams(ROLE_LIST);
  const { state } = list;
  const query = useRoleList({
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort.field,
    order: state.sort.order,
    search: state.search,
  });
  const rows = query.data?.data;
  const total = query.data?.pagination.totalItems;
  const updating = query.isPlaceholderData;
  const error = query.isError ? query.error : null;

  const rowActions = (role: Role): MenuItem[] => {
    const items: MenuItem[] = [
      { id: 'view', label: 'View details', icon: Eye, to: detailsLink(role) },
    ];
    if (allowsRole(role, 'update')) {
      items.push({
        id: 'edit',
        label: 'Edit',
        icon: Pencil,
        permissions: ['roles.update'],
        onSelect: () => {
          actions.edit(role);
        },
      });
    }
    if (allowsRole(role, 'delete')) {
      items.push({
        id: 'delete',
        label: 'Delete',
        icon: Trash2,
        destructive: true,
        permissions: ['roles.delete'],
        onSelect: () => {
          actions.remove(role);
        },
      });
    } else if (
      can('roles.delete') &&
      // Only for a role within the actor's authority: otherwise the role is read-only,
      // and the assignment is not the reason.
      allowsRole(role, 'update') &&
      !role.isSystemRole &&
      role.assignedEmployeeCount > 0
    ) {
      // An assigned role cannot be deleted; the item says why (ROL-01).
      items.push({
        id: 'delete-unavailable',
        label: `Delete unavailable: ${employeesText(role.assignedEmployeeCount)} assigned`,
        icon: Ban,
        disabled: true,
        onSelect: () => undefined,
      });
    }
    return items;
  };

  return (
    <>
      <PageHeader
        title="Roles & Permissions"
        subtitle="A role is a set of permissions. Each employee has exactly one."
        actions={createButton}
      />
      {tabs}
      <FilterBar
        updating={updating}
        search={{
          label: 'Search roles',
          placeholder: 'Search roles',
          value: state.search,
          onSearch: (search) => {
            list.update({ search });
          },
        }}
        onClearAll={() => {
          list.clear();
        }}
      />
      <DataTable
        caption="Roles"
        columns={roleColumns}
        rows={rows}
        getRowId={(role) => role.id}
        getRowLink={(role) => ({ to: detailsLink(role) })}
        rowActions={{ label: (role) => `Actions for role ${role.name}`, items: rowActions }}
        sorting={{
          fields: ROLE_SORT_FIELDS,
          value: state.sort,
          onChange: (sort) => {
            list.update({ sort });
          },
        }}
        updating={updating}
        error={
          error
            ? {
                requestId: error instanceof ApiError ? error.requestId : undefined,
                retrying: query.isFetching,
                onRetry: () => void query.refetch(),
              }
            : undefined
        }
        empty={{ title: 'No roles yet', description: 'Roles appear here after they are created.' }}
        noResults={list.filtered ? { onClear: list.clear } : undefined}
        pagination={
          total === undefined
            ? undefined
            : {
                page: state.page,
                pageSize: state.pageSize,
                total,
                onPageChange: (page) => {
                  list.update({ page });
                },
                onPageSizeChange: (pageSize) => {
                  list.update({ pageSize });
                },
              }
        }
      />
    </>
  );
}

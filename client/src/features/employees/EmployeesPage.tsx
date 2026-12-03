import { Eye, Pencil, ShieldCheck, UserCheck, UserPlus, UserX } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { DataTable } from '@/components/data-table/DataTable';
import { defineSelectFilter, type FilterChip } from '@/components/data-table/filter-bar';
import { FilterBar } from '@/components/data-table/FilterBar';
import { type ListParamsConfig, matching, oneOf } from '@/components/data-table/list-params';
import { useListSearchParams } from '@/components/data-table/use-list-search-params';
import { Button } from '@/components/ui/button';
import type { MenuItem } from '@/components/ui/dropdown-menu-items';
import { useSignedIn } from '@/features/auth/session-context';
import { useAllRoles } from '@/features/roles/role-api';
import { PageHeader } from '@/layouts/PageHeader';
import { ApiError } from '@/lib/api-error';
import { useCan } from '@/lib/permissions';
import { ActivationStatus } from './ActivationStatus';
import { AddEmployeeDialog } from './AddEmployeeDialog';
import { AssignRoleDialog } from './AssignRoleDialog';
import { EditEmployeeDialog } from './EditEmployeeDialog';
import { refreshAdministration, useEmployeeList } from './employee-api';
import { employeeColumns } from './employee-columns';
import {
  allows,
  type Employee,
  EMPLOYEE_SORT_FIELDS,
  EMPLOYEE_STATUSES,
  type EmployeeSortField,
  type EmployeeStatus,
  OBJECT_ID_PATTERN,
} from './employee-model';
import {
  activationState,
  detailsState,
  type EmployeeDialogKind,
  readViewState,
} from './employee-view-state';
import { EmployeeDetailsDialog } from './EmployeeDetailsDialog';
import { EmployeeStatusDialog } from './EmployeeStatusDialog';

interface EmployeeFilters {
  status: EmployeeStatus;
  roleId: string;
}

/** Search, filters, sort, and page live in the address (05, section 6). */
const EMPLOYEE_LIST: ListParamsConfig<EmployeeSortField, EmployeeFilters> = {
  sortFields: EMPLOYEE_SORT_FIELDS,
  defaultSort: { field: 'createdAt', order: 'desc' },
  search: 'url',
  filters: { status: oneOf(EMPLOYEE_STATUSES), roleId: matching(OBJECT_ID_PATTERN) },
};

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active (incl. awaiting activation)' },
  { value: 'inactive', label: 'Inactive' },
] as const;

type OpenDialog =
  { kind: 'add' } | { kind: Exclude<EmployeeDialogKind, 'details'>; employee: Employee };

/** EMP-01 at /employees, or EMP-02 after an employee was added. */
export function EmployeesPage() {
  const location = useLocation();
  const { activationId, detailsId } = readViewState(location.state);
  if (activationId) return <ActivationStatus employeeId={activationId} search={location.search} />;
  return <EmployeeList detailsId={detailsId} />;
}

function EmployeeList({ detailsId }: { detailsId: string | undefined }) {
  const can = useCan();
  const selfId = useSignedIn().user.id;
  const navigate = useNavigate();
  const { search: address } = useLocation();
  const queryClient = useQueryClient();
  const list = useListSearchParams(EMPLOYEE_LIST);
  const { state } = list;
  const { filters } = state;
  const canViewRoles = can('roles.view');
  const roles = useAllRoles(canViewRoles);
  const query = useEmployeeList({
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort.field,
    order: state.sort.order,
    search: state.search,
    status: filters.status,
    roleId: filters.roleId,
  });
  const [dialog, setDialog] = useState<OpenDialog | null>(null);

  const rows = query.data?.data;
  const total = query.data?.pagination.totalItems;
  const updating = query.isPlaceholderData;
  const canAdd = can('employees.create', 'employees.assignRole');

  /** EMP-D0 lives in the history entry's state, so Back closes it. */
  const openDetails = (employee: Employee) => {
    void navigate({ search: address }, { state: detailsState(employee.id) });
  };
  const closeDetails = () => {
    void navigate({ search: address }, { replace: true, state: null, preventScrollReset: true });
  };
  const closeDialog = (open: boolean) => {
    if (!open) setDialog(null);
  };
  const verify = () => {
    setDialog(null);
    void refreshAdministration(queryClient);
  };

  const rowActions = (employee: Employee): MenuItem[] => {
    const self = employee.id === selfId;
    const items: MenuItem[] = [
      {
        id: 'view',
        label: 'View details',
        icon: Eye,
        onSelect: () => {
          openDetails(employee);
        },
      },
    ];
    if (allows(employee, 'update')) {
      items.push({
        id: 'edit',
        label: 'Edit',
        icon: Pencil,
        permissions: ['employees.update'],
        onSelect: () => {
          setDialog({ kind: 'edit', employee });
        },
      });
    }
    // The own row never offers role or status actions (BR-EMP-04).
    if (!self && allows(employee, 'assignRole')) {
      items.push({
        id: 'role',
        label: 'Change role',
        icon: ShieldCheck,
        permissions: ['employees.assignRole'],
        onSelect: () => {
          setDialog({ kind: 'role', employee });
        },
      });
    }
    if (!self && allows(employee, 'changeStatus')) {
      const deactivate = employee.status === 'active';
      items.push({
        id: 'status',
        label: deactivate ? 'Deactivate' : 'Activate',
        icon: deactivate ? UserX : UserCheck,
        destructive: deactivate,
        permissions: ['employees.manageStatus'],
        onSelect: () => {
          setDialog({ kind: 'status', employee });
        },
      });
    }
    return items;
  };

  const roleOptions = (roles.data ?? []).map((role) => ({ value: role.id, label: role.name }));
  // A role filter that arrived by a link, for someone who cannot list roles.
  const chips: FilterChip[] =
    !canViewRoles && filters.roleId !== undefined
      ? [
          {
            id: 'roleId',
            label: 'Role: the selected role',
            onRemove: () => {
              list.update({ filters: { roleId: undefined } });
            },
          },
        ]
      : [];

  const error = query.isError ? query.error : null;

  return (
    <>
      <PageHeader
        title="Employees"
        subtitle="Staff accounts, their role, and their sign-in status."
        actions={
          canAdd ? (
            <Button
              variant="primary"
              onClick={() => {
                setDialog({ kind: 'add' });
              }}
            >
              <UserPlus aria-hidden="true" />
              Add employee
            </Button>
          ) : null
        }
      />
      <FilterBar
        updating={updating}
        search={{
          label: 'Search by employee number, name, or email',
          placeholder: 'Number, name, or email',
          value: state.search,
          onSearch: (search) => {
            list.update({ search });
          },
        }}
        filters={[
          defineSelectFilter({
            id: 'status',
            label: 'Status',
            allLabel: 'All statuses',
            options: STATUS_OPTIONS,
            value: filters.status,
            onChange: (status) => {
              list.update({ filters: { status } });
            },
          }),
          ...(canViewRoles
            ? [
                defineSelectFilter({
                  id: 'roleId',
                  label: 'Role',
                  allLabel: 'All roles',
                  options: roleOptions,
                  value: filters.roleId,
                  onChange: (roleId) => {
                    list.update({ filters: { roleId } });
                  },
                }),
              ]
            : []),
        ]}
        chips={chips}
        onClearAll={() => {
          list.clear();
        }}
      />
      <DataTable
        caption="Employees"
        columns={employeeColumns}
        rows={rows}
        getRowId={(employee) => employee.id}
        getRowLink={(employee) => ({ to: { search: address }, state: detailsState(employee.id) })}
        rowActions={{
          label: (employee) => `Actions for ${employee.firstName} ${employee.lastName}`,
          items: rowActions,
        }}
        sorting={{
          fields: EMPLOYEE_SORT_FIELDS,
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
        empty={{
          title: 'No employees yet',
          description: 'Employees appear here after they are added.',
        }}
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

      {detailsId && !dialog ? (
        <EmployeeDetailsDialog
          key={detailsId}
          employeeId={detailsId}
          initial={rows?.find((employee) => employee.id === detailsId)}
          selfId={selfId}
          onOpenChange={(open) => {
            if (!open) closeDetails();
          }}
          onAction={(kind, employee) => {
            setDialog({ kind, employee });
            closeDetails();
          }}
        />
      ) : null}
      {dialog?.kind === 'add' ? (
        <AddEmployeeDialog
          onOpenChange={closeDialog}
          onVerify={verify}
          onCreated={(employee) => {
            void navigate({ search: address }, { state: activationState(employee.id) });
          }}
        />
      ) : null}
      {dialog?.kind === 'edit' ? (
        <EditEmployeeDialog
          employee={dialog.employee}
          onOpenChange={closeDialog}
          onVerify={verify}
        />
      ) : null}
      {dialog?.kind === 'role' ? (
        <AssignRoleDialog employee={dialog.employee} onOpenChange={closeDialog} onVerify={verify} />
      ) : null}
      {dialog?.kind === 'status' ? (
        <EmployeeStatusDialog
          employee={dialog.employee}
          onOpenChange={closeDialog}
          onVerify={verify}
        />
      ) : null}
    </>
  );
}

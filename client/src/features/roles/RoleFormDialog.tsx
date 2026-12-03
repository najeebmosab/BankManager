import { RefreshCw } from 'lucide-react';
import { useId, useRef } from 'react';
import { useController, useWatch } from 'react-hook-form';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { CheckboxChoice } from '@/components/forms/CheckboxChoice';
import { FieldError } from '@/components/forms/FieldError';
import { useFormStatus } from '@/components/forms/form-context';
import { FormGrid } from '@/components/forms/FormGrid';
import { TextAreaField } from '@/components/forms/TextAreaField';
import { TextField } from '@/components/forms/TextField';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { adminFailureOf } from '@/features/employees/admin/admin-failure';
import { useSignedIn } from '@/features/auth/session-context';
import { AdminFormDialog } from '@/features/employees/admin/AdminFormDialog';
import { useToast } from '@/hooks/use-toast';
import { usePermissionCatalog, useRoleChange } from './role-api';
import {
  type RoleFormInput,
  roleChanges,
  roleFormSchema,
  type RoleFormValues,
} from './role-form-schemas';
import {
  employeesText,
  groupByModule,
  type Permission,
  type Role,
  ROLE_DESCRIPTION_MAX_LENGTH,
  ROLE_NAME_MAX_LENGTH,
} from './role-model';

interface PermissionFieldsProps {
  catalog: readonly Permission[];
  /** A blocking refusal: nothing can be changed any more. */
  locked: boolean;
}

/**
 * Permissions as checkboxes, one fieldset per module with a live count. A permission
 * the actor lacks cannot be granted here (BR-RBAC-03); the server decides anyway.
 */
function PermissionFields({ catalog, locked }: PermissionFieldsProps) {
  // The actor's own permissions: presentation only.
  const held = new Set<string>(useSignedIn().user.permissions);
  const errorId = useId();
  const { submitting } = useFormStatus();
  const { field, fieldState } = useController<RoleFormInput, 'permissionKeys'>({
    name: 'permissionKeys',
  });
  const selected = useWatch<RoleFormInput, 'permissionKeys'>({ name: 'permissionKeys' });
  const error = fieldState.error?.message;
  const limited = catalog.some((permission) => !held.has(permission.key));

  const toggle = (key: string, checked: boolean) => {
    const next = checked ? [...selected, key] : selected.filter((held) => held !== key);
    field.onChange(next);
  };

  return (
    <div data-field="permissionKeys" className="space-y-4">
      <h3>Permissions</h3>
      {limited ? (
        <Alert title="Some permissions are unavailable">
          <p>You can grant only the permissions your own role holds.</p>
        </Alert>
      ) : null}
      {error ? <FieldError id={errorId} message={error} /> : null}
      <div className="grid items-start gap-3 @[40rem]/dialog:grid-cols-2">
        {groupByModule(catalog).map(({ module, permissions }) => {
          const count = permissions.filter((permission) =>
            selected.includes(permission.key),
          ).length;
          return (
            <fieldset
              key={module}
              aria-describedby={error ? errorId : undefined}
              // As the reference: the legend sits inside the border, above the choices.
              className="min-w-0 space-y-3 rounded-control border border-border px-4 py-3 [&>legend+*]:clear-both"
            >
              <legend className="float-left mb-3 flex w-full justify-between gap-2 font-semibold">
                <span>{module}</span>
                <span className="text-fg-muted">
                  {count} of {permissions.length}
                </span>
              </legend>
              {permissions.map((permission) => {
                const grantable = held.has(permission.key);
                return (
                  <CheckboxChoice
                    key={permission.key}
                    ref={permission === permissions[0] ? field.ref : undefined}
                    label={permission.name}
                    hint={
                      grantable
                        ? permission.description
                        : `${permission.description} Unavailable: your role does not include it.`
                    }
                    error={undefined}
                    disabled={locked || submitting || !grantable}
                    checked={selected.includes(permission.key)}
                    onCheckedChange={(checked) => {
                      toggle(permission.key, checked);
                    }}
                    onBlur={field.onBlur}
                  />
                );
              })}
            </fieldset>
          );
        })}
      </div>
    </div>
  );
}

const UNSUPPORTED_MESSAGE =
  'It holds permissions that this version of the application does not know, and saving could remove them. Reload the page to update the application, then try again.';

export interface RoleFormDialogProps {
  /** Omitted to create a role (ROL-D1). */
  role?: Role | undefined;
  onOpenChange: (open: boolean) => void;
  onVerify: () => void;
  onSaved?: ((role: Role) => void) | undefined;
}

/** ROL-D1 and ROL-D2. */
export function RoleFormDialog({ role, onOpenChange, onVerify, onSaved }: RoleFormDialogProps) {
  const catalog = usePermissionCatalog();
  const change = useRoleChange();
  const { toast } = useToast();
  const before: RoleFormValues = {
    name: role?.name ?? '',
    description: role?.description ?? '',
    permissionKeys: role ? [...role.permissionKeys] : [],
  };
  const saved = useRef<Role | null>(null);
  // The role holds permissions this client does not know. Saving would send a set without
  // them, so editing is refused here instead of removing them silently.
  const unsupported = role !== undefined && role.unknownPermissionKeys.length > 0;

  return (
    <AdminFormDialog
      onOpenChange={onOpenChange}
      title={role ? 'Edit role' : 'Create role'}
      size="lg"
      schema={roleFormSchema}
      defaultValues={before}
      submitLabel={role ? 'Save changes' : 'Create role'}
      progressText="Saving…"
      submitDisabled={catalog.data === undefined || unsupported}
      onSubmit={async (values) => {
        if (unsupported) {
          return {
            failure: {
              title: 'This role cannot be edited here',
              message: UNSUPPORTED_MESSAGE,
            },
            blocking: true,
            reload: false,
          };
        }
        try {
          if (role) {
            const body = roleChanges(before, values);
            if (Object.keys(body).length === 0) {
              return {
                failure: { message: 'Nothing has changed. Change a field, or cancel.' },
                blocking: false,
                reload: false,
              };
            }
            saved.current = await change.mutateAsync({ kind: 'update', id: role.id, body });
          } else {
            saved.current = await change.mutateAsync({ kind: 'create', body: values });
          }
          return undefined;
        } catch (error) {
          return adminFailureOf(error, {
            overrides: {
              PRIVILEGE_ESCALATION_DENIED: {
                title: 'This role is beyond your authority',
                message:
                  'It includes, or would include, a permission that your role does not hold.',
                // Creating: another set of permissions can be chosen.
                blocking: role !== undefined,
              },
            },
          });
        }
      }}
      onSuccess={() => {
        toast({ message: role ? 'Role updated' : 'Role created' });
        if (saved.current) onSaved?.(saved.current);
      }}
      onReload={(blocked) => {
        if (blocked) onVerify();
        else void catalog.refetch();
      }}
    >
      {({ blocked: refused }) => {
        const blocked = refused || unsupported;
        return (
          <>
            {unsupported ? (
              <Alert tone="warning" title="This role cannot be edited here">
                <p>{UNSUPPORTED_MESSAGE}</p>
              </Alert>
            ) : null}
            <FormGrid>
              <TextField<RoleFormInput>
                name="name"
                label="Role name"
                maxLength={ROLE_NAME_MAX_LENGTH}
                readOnly={blocked}
                hint="2 to 60 characters. Names are unique, ignoring case."
                wide
              />
              <TextAreaField<RoleFormInput>
                name="description"
                label="Description"
                optional
                maxLength={ROLE_DESCRIPTION_MAX_LENGTH}
                readOnly={blocked}
                hint="At most 250 characters."
                wide
              />
            </FormGrid>
            {role && role.assignedEmployeeCount > 0 && !blocked ? (
              <Alert tone="warning">
                <p>
                  {employeesText(role.assignedEmployeeCount)}{' '}
                  {role.assignedEmployeeCount === 1 ? 'holds' : 'hold'} this role. Permission
                  changes apply from their next request.
                </p>
              </Alert>
            ) : null}
            {catalog.data ? (
              <PermissionFields catalog={catalog.data} locked={blocked} />
            ) : catalog.isError ? (
              <Alert
                tone="danger"
                live
                title="Permissions could not be loaded"
                actions={
                  <Button
                    size="sm"
                    loading={catalog.isFetching}
                    loadingText="Trying again…"
                    onClick={() => void catalog.refetch()}
                  >
                    <RefreshCw aria-hidden="true" />
                    Try again
                  </Button>
                }
              />
            ) : (
              <LoadingSkeleton shape="details" count={4} />
            )}
          </>
        );
      }}
    </AdminFormDialog>
  );
}

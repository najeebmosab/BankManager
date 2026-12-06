/** API-05 (own profile) and API-08 (own password). Answers are never kept in storage. */
import { useMutation } from '@tanstack/react-query';
import { useApiClient, useSessionController } from '@/features/auth/session-context';
import { meSchema } from '@/features/auth/me';
import { z } from 'zod';
import type { EditEmployeeValues } from '@/features/employees/employee-form-schemas';

export function useUpdateProfile() {
  const api = useApiClient();
  const controller = useSessionController();
  return useMutation({
    mutationFn: (body: Partial<EditEmployeeValues>) =>
      api.request('/auth/me', { schema: meSchema, method: 'PATCH', body }),
    onSuccess: (me) => {
      controller.updateUser(me);
    },
  });
}

export function useChangePassword() {
  const api = useApiClient();
  const controller = useSessionController();
  return useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string }) =>
      api.request('/auth/change-password', {
        schema: z.object({}),
        method: 'POST',
        body,
        // The answer clears the refresh cookie.
        credentials: 'include',
      }),
    onSuccess: () => {
      controller.endAfterPasswordChange();
    },
  });
}

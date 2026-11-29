import { Button, type ButtonProps } from '@/components/ui/button';
import { useFormStatus } from './form-context';

/** Shows progress and ignores further activation while the form is submitting. */
export function FormSubmitButton({
  variant = 'primary',
  loadingText = 'Working…',
  ...props
}: Omit<ButtonProps, 'type' | 'loading'>) {
  const { submitting } = useFormStatus();

  return (
    <Button
      type="submit"
      variant={variant}
      loading={submitting}
      loadingText={loadingText}
      {...props}
    />
  );
}

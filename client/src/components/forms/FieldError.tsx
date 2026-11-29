import { CircleAlert } from 'lucide-react';

export function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="flex items-start gap-1 text-xs text-danger-text">
      <CircleAlert aria-hidden="true" className="size-4" />
      <span>{message}</span>
    </p>
  );
}

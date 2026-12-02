import { Eye, EyeOff } from 'lucide-react';
import { type ComponentProps, useState } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type PasswordInputProps = Omit<ComponentProps<'input'>, 'type'> & {
  /** Name of the reveal button, for example "Show new password". It does not change. */
  revealLabel?: string;
};

/**
 * A password field with a reveal button whose pressed state says whether the text is
 * shown. Paste is allowed, nothing is cut or rewritten, and there is no strength meter.
 * The text is hidden again when the field becomes read-only and when it stops being so,
 * as around a submission, so that the next attempt is not typed in clear text.
 */
export function PasswordInput({
  revealLabel = 'Show password',
  className,
  disabled,
  readOnly,
  ...props
}: PasswordInputProps) {
  const [revealed, setRevealed] = useState(false);
  const [wasReadOnly, setWasReadOnly] = useState(readOnly);
  if (readOnly !== wasReadOnly) {
    setWasReadOnly(readOnly);
    setRevealed(false);
  }
  const Icon = revealed ? EyeOff : Eye;

  return (
    <div className="relative flex items-center">
      <Input
        // A revealed password must not reach a spelling service or be "corrected".
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        {...props}
        disabled={disabled}
        readOnly={readOnly}
        type={revealed ? 'text' : 'password'}
        className={cn('pr-12', className)}
      />
      <IconButton
        size="sm"
        label={revealLabel}
        aria-pressed={revealed}
        aria-controls={props.id}
        disabled={disabled}
        className="absolute right-1 [&_.lucide]:size-5"
        onClick={() => {
          setRevealed((shown) => !shown);
        }}
      >
        <Icon aria-hidden="true" />
      </IconButton>
    </div>
  );
}

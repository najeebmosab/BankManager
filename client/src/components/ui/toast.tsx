import { CircleAlert, CircleCheck, Info, type LucideIcon, TriangleAlert, X } from 'lucide-react';
import { Toast as Primitive } from 'radix-ui';
import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react';
import { type ToastApi, ToastContext, type ToastInput, type ToastTone } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { IconButton } from './icon-button';

const AUTO_DISMISS_MS = 6000;

interface ToneStyle {
  icon: LucideIcon;
  border: string;
  text: string;
  duration: number;
}

const TONES: Record<ToastTone, ToneStyle> = {
  success: {
    icon: CircleCheck,
    border: 'border-l-success-text',
    text: 'text-success-text',
    duration: AUTO_DISMISS_MS,
  },
  info: {
    icon: Info,
    border: 'border-l-info-text',
    text: 'text-info-text',
    duration: AUTO_DISMISS_MS,
  },
  warning: {
    icon: TriangleAlert,
    border: 'border-l-warning-text',
    text: 'text-warning-text',
    duration: Infinity,
  },
  danger: {
    icon: CircleAlert,
    border: 'border-l-danger-text',
    text: 'text-danger-text',
    duration: Infinity,
  },
};

type ToastEntry = Required<ToastInput> & { id: string };

/** Provides `useToast()` and renders the toasts, announced politely. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<ToastEntry[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: string) => {
    setEntries((current) => current.filter((entry) => entry.id !== id));
  }, []);

  const toast = useCallback(({ message, tone = 'success' }: ToastInput) => {
    nextId.current += 1;
    const id = `toast-${nextId.current}`;
    setEntries((current) => [...current, { id, message, tone }]);
    return id;
  }, []);

  const clear = useCallback(() => {
    setEntries([]);
  }, []);

  const api = useMemo<ToastApi>(() => ({ toast, dismiss, clear }), [toast, dismiss, clear]);

  return (
    <ToastContext value={api}>
      <Primitive.Provider label="Notification" swipeDirection="right">
        {children}
        {entries.map(({ id, message, tone }) => {
          const { icon: Icon, border, text, duration } = TONES[tone];
          return (
            <Primitive.Root
              key={id}
              type="background"
              duration={duration}
              onOpenChange={(open) => {
                if (!open) dismiss(id);
              }}
              className={cn(
                'pointer-events-auto flex w-full animate-dialog items-center gap-3 sm:max-w-96',
                'rounded-control border border-l-4 border-border bg-surface py-2 pr-2 pl-4',
                'elevation-md',
                border,
              )}
            >
              <Icon aria-hidden="true" className={text} />
              <Primitive.Description className="min-w-0 flex-1 wrap-anywhere">
                {message}
              </Primitive.Description>
              <Primitive.Close asChild>
                <IconButton label="Dismiss message" size="sm">
                  <X aria-hidden="true" />
                </IconButton>
              </Primitive.Close>
            </Primitive.Root>
          );
        })}
        <Primitive.Viewport className="pointer-events-none fixed right-4 bottom-4 left-4 z-(--z-toast) flex flex-col items-end gap-2" />
      </Primitive.Provider>
    </ToastContext>
  );
}

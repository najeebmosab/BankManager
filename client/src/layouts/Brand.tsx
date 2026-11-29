import { cn } from '@/lib/utils';

export interface BrandProps {
  name: string;
  /** Classes for the name, for example to hide it visually in the icon rail. */
  nameClassName?: string | undefined;
}

export function Brand({ name, nameClassName }: BrandProps) {
  return (
    <>
      <svg aria-hidden="true" viewBox="0 0 32 32" className="block size-8 shrink-0">
        <rect width="32" height="32" rx="8" className="fill-primary" />
        <path
          d="M8 23V9l8 8 8-8v14"
          fill="none"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-white"
        />
      </svg>
      <span title={name} className={cn('min-w-0 truncate font-semibold', nameClassName)}>
        {name}
      </span>
    </>
  );
}

import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Token names that tailwind-merge cannot recognise by itself.
const twMerge = extendTailwindMerge<'elevation'>({
  extend: {
    theme: { radius: ['control', 'card', 'dialog'] },
    classGroups: { elevation: [{ elevation: ['sm', 'md', 'lg'] }] },
  },
});

/** Class name helper expected by shadcn/ui components. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

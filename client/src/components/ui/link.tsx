import { ArrowLeft } from 'lucide-react';
import { Link, type LinkProps } from 'react-router';
import { cn } from '@/lib/utils';
import { linkVariants } from './link-variants';

/** Navigation is a link; an action is a button. */
export function TextLink({ className, ...props }: LinkProps) {
  return <Link className={cn(linkVariants(), className)} {...props} />;
}

/** Link to the parent page. The text names the destination. */
export function BackLink({ className, children, ...props }: LinkProps) {
  return (
    <Link className={cn(linkVariants(), className)} {...props}>
      <ArrowLeft aria-hidden="true" className="size-4" />
      {children}
    </Link>
  );
}

/** The link of a table row or record. Its text must name the record. */
export function RowLink({ className, ...props }: LinkProps) {
  return <Link className={cn(linkVariants({ variant: 'row' }), className)} {...props} />;
}

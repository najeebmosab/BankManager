import { domAnimation, LazyMotion, useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import type { ReactNode } from 'react';
import { DURATION, EASE, ENTER_OFFSET } from '@/lib/motion';

export interface PageTransitionProps {
  children: ReactNode;
  className?: string;
}

/**
 * Fade with a small rise when a page appears; key it by path. Only the entrance is
 * animated, so input is never delayed. At rest the transform is `none`, which keeps
 * fixed-position descendants relative to the viewport.
 */
export function PageTransition({ children, className }: PageTransitionProps) {
  const reduced = useReducedMotion();

  return (
    <LazyMotion features={domAnimation} strict>
      <m.div
        {...(className === undefined ? {} : { className })}
        initial={reduced ? false : { opacity: 0, y: ENTER_OFFSET }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: DURATION.page, ease: EASE.enter }}
      >
        {children}
      </m.div>
    </LazyMotion>
  );
}

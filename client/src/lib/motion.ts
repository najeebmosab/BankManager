/**
 * Motion values for Motion for React, in seconds. They mirror the motion tokens; a test
 * compares them with docs/design/tokens/design-tokens.json. Reduced motion is honoured
 * by `MotionConfig reducedMotion="user"` in the application providers and by CSS.
 */
export const DURATION = {
  feedback: 0.15,
  dropdown: 0.15,
  modal: 0.22,
  page: 0.25,
  sidebar: 0.25,
  staggerStep: 0.05,
  success: 0.4,
} as const;

export const EASE = {
  standard: [0.2, 0, 0, 1],
  enter: [0.05, 0.7, 0.1, 1],
  exit: [0.3, 0, 0.8, 0.15],
} as const;

/** Fade with an 8px rise, used for page content. */
export const ENTER_OFFSET = 8;

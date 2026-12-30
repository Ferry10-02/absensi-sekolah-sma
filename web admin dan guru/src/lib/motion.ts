import type { CSSProperties } from "react";

export const MOTION_DURATION = {
  micro: 150,
  fast: 180,
  base: 240,
  page: 230,
  slow: 360,
  openingVisual: 1150,
  openingExit: 320,
  countUp: 650,
} as const;

export const MOTION_EASE = {
  standard: "cubic-bezier(0.22, 1, 0.36, 1)",
  smooth: "cubic-bezier(0.4, 0, 0.2, 1)",
  exit: "cubic-bezier(0.4, 0, 1, 1)",
} as const;

export const MOTION_STAGGER = {
  tight: 35,
  normal: 55,
  relaxed: 80,
  maxDelay: 320,
} as const;

export function getStaggerStyle(
  index: number,
  options?: {
    stepMs?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    reducedMotion?: boolean;
  },
): CSSProperties | undefined {
  if (options?.reducedMotion) {
    return undefined;
  }

  const step = options?.stepMs ?? MOTION_STAGGER.normal;
  const base = options?.baseDelayMs ?? 0;
  const max = options?.maxDelayMs ?? MOTION_STAGGER.maxDelay;
  const delay = Math.min(base + index * step, max);

  return {
    animationDelay: `${delay}ms`,
  };
}

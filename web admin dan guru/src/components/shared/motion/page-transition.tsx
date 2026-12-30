import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/utils";
import type { ReactNode } from "react";
import { useLocation } from "react-router";

interface PageTransitionProps {
  children: ReactNode;
  className?: string;
}

/**
 * Transisi antarhalaman ringan (230ms fade + 8px translateY) berbasis key route stabil.
 * Tidak menunda navigasi, tidak mengosongkan layar, dan menghormati prefers-reduced-motion.
 */
export function PageTransition({ children, className }: PageTransitionProps) {
  const { pathname } = useLocation();
  const reducedMotion = useReducedMotion();

  return (
    <div
      key={pathname}
      className={cn(!reducedMotion && "motion-page-enter", className)}
    >
      {children}
    </div>
  );
}

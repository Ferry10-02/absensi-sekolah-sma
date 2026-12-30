import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { MOTION_DURATION } from "@/lib/motion";
import { useEffect, useRef, useState } from "react";

interface UseCountUpOptions {
  /** Durasi animasi count-up dalam milidetik. */
  durationMs?: number;
  /** Jumlah angka desimal (default 0 untuk bilangan bulat). */
  decimals?: number;
  /** Hanya mulai animasi ketika data aktual sudah tersedia. */
  enabled?: boolean;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Menganimasikan angka secara halus dari 0 ke nilai aktual saat data pertama kali dimuat,
 * serta dari nilai sebelumnya ke nilai baru hanya ketika nilai aktual benar-benar berubah.
 * Tidak memutar ulang saat rerender biasa, menghormati prefers-reduced-motion,
 * dan menampilkan 0 secara langsung bila nilai aktual adalah 0.
 */
export function useCountUp(
  target: number,
  options?: UseCountUpOptions,
): number {
  const reducedMotion = useReducedMotion();
  const durationMs = options?.durationMs ?? MOTION_DURATION.countUp;
  const decimals = options?.decimals ?? 0;
  const enabled = options?.enabled ?? true;

  const safeTarget = Number.isFinite(target) ? target : 0;

  const [displayValue, setDisplayValue] = useState<number>(() =>
    reducedMotion || !enabled ? safeTarget : 0,
  );

  const lastAnimatedTargetRef = useRef<number | null>(
    reducedMotion ? safeTarget : null,
  );
  const currentValueRef = useRef<number>(
    reducedMotion || !enabled ? safeTarget : 0,
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }

    // Jika target tidak berubah dan nilai tampilan sudah mencapai target, jangan putar ulang.
    if (
      lastAnimatedTargetRef.current === safeTarget &&
      currentValueRef.current === safeTarget
    ) {
      return;
    }

    const fromValue =
      lastAnimatedTargetRef.current === null ? 0 : currentValueRef.current;

    lastAnimatedTargetRef.current = safeTarget;

    if (reducedMotion || fromValue === safeTarget || durationMs <= 0) {
      currentValueRef.current = safeTarget;
      const frame = window.requestAnimationFrame(() => {
        setDisplayValue(safeTarget);
      });
      return () => {
        window.cancelAnimationFrame(frame);
        if (currentValueRef.current !== safeTarget) {
          lastAnimatedTargetRef.current = null;
        }
      };
    }

    let rafId = 0;
    const startTime = performance.now();
    const delta = safeTarget - fromValue;
    const factor = Math.pow(10, decimals);

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const eased = easeOutCubic(progress);
      const nextRaw = fromValue + delta * eased;
      const rounded =
        progress >= 1
          ? safeTarget
          : Math.round(nextRaw * factor) / factor;

      currentValueRef.current = rounded;
      setDisplayValue(rounded);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafId);
      // Penting untuk React 19 StrictMode: bila cleanup membatalkan rAF sebelum selesai,
      // izinkan efek mount kedua menjalankan animasi hingga mencapai safeTarget.
      if (currentValueRef.current !== safeTarget) {
        lastAnimatedTargetRef.current = null;
      }
    };
  }, [safeTarget, enabled, reducedMotion, durationMs, decimals]);

  return reducedMotion ? safeTarget : displayValue;
}

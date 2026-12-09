"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import type { Result } from "@/lib/safe";

/** Runs a server action returning Result, toasts the outcome. */
export function useRun() {
  const [pending, start] = useTransition();
  function run<T>(call: () => Promise<Result<T>>, opts: { success?: string; onOk?: (data: T) => void } = {}) {
    start(async () => {
      const r = await call();
      if (!r.ok) return void toast.error(r.error);
      if (opts.success) toast.success(opts.success);
      opts.onOk?.(r.data);
    });
  }
  return [pending, run] as const;
}

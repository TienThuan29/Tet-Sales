import "server-only";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireAuth } from "@/lib/auth";

export type Result<T = void> = { ok: true; data: T } | { ok: false; error: string };

/** Wraps a server action: checks auth, turns errors into a message the client can show. */
export async function safe<T>(fn: () => Promise<T>, revalidate = true): Promise<Result<T>> {
  try {
    await requireAuth();
    const data = await fn();
    if (revalidate) revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (e) {
    unstable_rethrow(e);
    console.error(e);
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

// lib/optimistic.ts — "show first, save after" for every quick edit (aoo pattern).
// apply() changes the screen at once; run() saves in the background; if the save fails,
// rollback() undoes ONLY this change (write it as the inverse, not a snapshot, so other
// edits made meanwhile survive) and the admin gets a toast.

import { toast } from 'sonner';

export async function optimistic<T>({
  apply,
  run,
  rollback,
  onSaved,
  error = 'บันทึกไม่สำเร็จ',
}: {
  apply: () => void;
  run: () => Promise<T>;
  rollback: () => void;
  /** swap a temporary row for the saved one (ids from the DB …) */
  onSaved?: (result: T) => void;
  error?: string;
}): Promise<T | undefined> {
  apply();
  try {
    const result = await run();
    onSaved?.(result);
    return result;
  } catch (e) {
    rollback();
    const detail = e instanceof Error && e.message ? `: ${e.message}` : '';
    toast.error(`${error}${detail}`);
    return undefined;
  }
}

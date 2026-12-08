/**
 * Applies a partial update from a PATCH body: keys that are `undefined` (left out of the request)
 * keep their current value, while `null` is an explicit "clear this field".
 */
export function applyPatch<T extends object>(current: T, patch: { [K in keyof T]?: T[K] | undefined }): T {
  const next = { ...current };
  for (const key of Object.keys(patch) as (keyof T)[]) {
    const value = patch[key];
    if (value !== undefined) next[key] = value as T[keyof T];
  }
  return next;
}

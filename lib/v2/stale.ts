/**
 * A page left open across a release asks for script chunks the new release no longer has.
 * That is not a missing WebGL: reload once to pick up the current build instead of showing
 * the still image. A session flag per page stops a reload loop if the chunk really is gone.
 */
export function reloadIfStale(e: unknown): boolean {
  const m = String((e as { message?: string; name?: string })?.name ?? '') + ' ' + String((e as { message?: string })?.message ?? e);
  if (!/ChunkLoadError|Loading chunk|dynamically imported module|Importing a module script failed|error loading dynamically/i.test(m)) return false;
  try {
    const k = `stale-reload:${location.pathname}`;
    if (sessionStorage.getItem(k)) return false;
    sessionStorage.setItem(k, '1');
  } catch { return false; }
  location.reload();
  return true;
}

/** A fresh document loads the current route chunks after an outdated tab loses one. */
export function isModuleLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /importing a module script failed|failed to fetch dynamically imported module|error loading dynamically imported module|loading chunk .+ failed|unable to preload css/i.test(
    message,
  );
}

export function recoverModuleLoad(error: unknown): boolean {
  if (typeof window === "undefined" || !isModuleLoadError(error)) return false;
  const key = `module-recovery:${window.location.pathname}`;
  try {
    const last = Number(window.sessionStorage.getItem(key));
    const now = Date.now();
    // A persistent network failure must not trap the visitor in a reload loop.
    if (last && now - last < 60_000) return false;
    window.sessionStorage.setItem(key, String(now));
  } catch {
    // With storage blocked, leave the ordinary retry action available.
    return false;
  }
  window.location.reload();
  return true;
}

/** The value comes back the same through JSON (no Map, Set, Date, function or undefined in arrays). */
export function jsonSafe(v: unknown, path = "data"): string | null {
  if (v === null || typeof v === "string" || typeof v === "boolean") return null;
  if (typeof v === "number") return Number.isFinite(v) ? null : `${path} is ${v}`;
  if (typeof v === "undefined") return null;
  if (typeof v !== "object") return `${path} is a ${typeof v}`;
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      if (v[i] === undefined) return `${path}[${i}] is undefined`;
      const bad = jsonSafe(v[i], `${path}[${i}]`);
      if (bad) return bad;
    }
    return null;
  }
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null)
    return `${path} is a ${(v as object).constructor?.name ?? "non-plain object"}`;
  for (const [k, x] of Object.entries(v)) {
    const bad = jsonSafe(x, `${path}.${k}`);
    if (bad) return bad;
  }
  return null;
}

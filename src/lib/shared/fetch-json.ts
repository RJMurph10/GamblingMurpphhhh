const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * A saved file, tried three times. A file that doesn't exist (404) is null; anything else that goes wrong throws,
 * so the page keeps the copy it already has instead of taking "nothing" as the answer.
 */
export async function fetchJson<T>(url: string, pause = 600): Promise<T | null> {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url);
      if (r.status === 404) return null;
      if (r.ok) return (await r.json()) as T;
      throw new Error(`${r.status} ${url}`);
    } catch (e) {
      if (i >= 2) throw e;
      await wait(pause * (i + 1));
    }
  }
}

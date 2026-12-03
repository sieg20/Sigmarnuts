/**
 * Fetch a JSON data file, retrying server errors twice. The static build never needs it, but
 * `npm run dev` can answer the first requests to a `/data/*` route with a 500 while it compiles
 * the route (see PROGRESS.md), which used to fail the list editor until a reload.
 */
export async function fetchJson<T>(url: string, what: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url);
    if (r.ok) return (await r.json()) as T;
    if (r.status < 500 || attempt >= 2) throw new Error(`Couldn't load ${what} (${r.status})`);
    await new Promise((done) => setTimeout(done, 300 * (attempt + 1)));
  }
}

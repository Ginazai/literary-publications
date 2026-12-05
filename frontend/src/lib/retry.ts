// A sleeping Render free instance answers 502/503/504 (or hangs) for up to a minute or two while it
// boots. Treat those as "not ready yet" and keep asking until the budget runs out.
const transient = (status: number) => status >= 500 || status === 408 || status === 429

export async function fetchRetry(
  attempt: () => Promise<Response>,
  { budgetMs = 180_000, delay = (n: number) => Math.min(2000 * (n + 1), 8000), onWait = () => {} } = {},
): Promise<Response> {
  const deadline = Date.now() + budgetMs
  for (let n = 0; ; n++) {
    try {
      const res = await attempt()
      if (!transient(res.status)) return res
    } catch { /* network error or per-attempt timeout: same as not ready */ }
    if (Date.now() >= deadline) throw new Error('The server is taking too long to wake up. Please try again in a minute.')
    onWait()
    await new Promise(r => setTimeout(r, delay(n)))
  }
}

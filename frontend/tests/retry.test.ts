import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchRetry } from '../src/lib/retry.ts'

const fast = { delay: () => 0 }
const res = (status: number) => new Response('', { status })

test('keeps asking while the server is waking (network error, then 503), then returns the good response', async () => {
  const steps = [() => Promise.reject(new TypeError('fetch failed')), () => Promise.resolve(res(503)), () => Promise.resolve(res(200))]
  let waits = 0
  const r = await fetchRetry(() => steps.shift()!(), { ...fast, onWait: () => waits++ })
  assert.equal(r.status, 200); assert.equal(waits, 2)
})
test('a 404 is a real answer, not a sleeping server: returned at once', async () => {
  let calls = 0
  const r = await fetchRetry(() => { calls++; return Promise.resolve(res(404)) }, fast)
  assert.equal(r.status, 404); assert.equal(calls, 1)
})
test('gives up with a readable message once the budget is spent', async () => {
  await assert.rejects(fetchRetry(() => Promise.resolve(res(502)), { ...fast, budgetMs: 20 }), /taking too long to wake up/)
})

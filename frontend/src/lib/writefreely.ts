import { ALIASES } from '../config'
import { marked } from 'marked'
import DOMPurify from 'dompurify'

import { Essay, kindOf, toEssay } from './post'
import { fetchRetry } from './retry'
export type { Essay }
export interface Publication { alias: string; title: string; kind: string; essays: Essay[] }
const BASE = (import.meta.env.VITE_WF_BASE as string) || '/wf'
let cache: Promise<Publication[]> | null = null
let loaded: Publication[] | null = null

/** True while requests are being retried because the free-tier backend is still waking up. */
let waking = false
const listeners = new Set<() => void>()
const setWaking = (v: boolean) => { if (waking !== v) { waking = v; listeners.forEach(l => l()) } }
export const subscribeWaking = (l: () => void) => (listeners.add(l), () => { listeners.delete(l) })
export const isWaking = () => waking

async function getJson(path: string) {
  // WriteFreely answers the blog-info request with a redirect to the HTML page unless Accept is exactly this.
  let res: Response
  try {
    res = await fetchRetry(
      () => fetch(`${BASE}/${path}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(25_000) }),
      { onWait: () => setWaking(true) },
    )
  } finally {
    setWaking(false)
  }
  if (!res.ok) throw new Error(`WriteFreely returned ${res.status} for ${path}`)
  if (!(res.headers.get('content-type') ?? '').includes('json')) throw new Error('Got a web page instead of JSON. Check that the /wf proxy points to your WriteFreely /api.')
  return res.json()
}

async function loadPublication(alias: string): Promise<Publication> {
  const meta = await getJson(`collections/${alias}`).catch(e => { console.warn(`Could not read blog "${alias}":`, e.message); return null })
  const title = meta?.data?.title || alias
  const essays: Essay[] = []
  for (let n = 1; n < 50; n++) {
    const json = await getJson(`collections/${alias}/posts?page=${n}`)
    const posts = json.data?.posts ?? []
    if (!posts.length) break
    essays.push(...posts.map((p: any) => toEssay(p, alias)))
  }
  return { alias, title, kind: kindOf(meta?.data?.format), essays }
}

export interface Site { name: string; description: string }
let siteCache: Promise<Site> | null = null
/** Site name and description as set in WriteFreely (site_name / site_description), via its NodeInfo endpoint. */
export function getSite(): Promise<Site> {
  siteCache ??= getJson('nodeinfo')
    .then(j => ({ name: String(j.metadata?.nodeName ?? ''), description: String(j.metadata?.nodeDescription ?? '') }))
    .catch(e => { console.warn('Could not read site info:', e.message); return { name: '', description: '' } })
  return siteCache
}

export function getPublications(): Promise<Publication[]> {
  cache ??= Promise.all(ALIASES.map(loadPublication)).then(p => (loaded = p), e => { cache = null; throw e }) // don't cache a failure
  return cache
}

/** The publications if they have already loaded, so a page change renders them at once instead of flashing a skeleton. */
export const loadedPublications = () => loaded

/** Markdown -> sanitized HTML. `<!-- pagebreak -->` becomes a forced page break. */
export function renderBody(md: string): string {
  const html = marked.parse(md.replace(/<!--\s*pagebreak\s*-->/g, '\n\n<hr class="pagebreak">\n\n'), { async: false }) as string // taste-skill-ignore: structural page-break marker, removed by paginate.ts, never drawn
  return DOMPurify.sanitize(html, { ADD_ATTR: ['class'] })
}

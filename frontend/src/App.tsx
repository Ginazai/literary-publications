import { ReactNode, useEffect, useMemo, useState } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { ArrowRight } from '@phosphor-icons/react'
import MiniSearch from 'minisearch'
import { useSite, useWaking } from './lib/site'
import { Essay as EssayData, Publication, getPublications, loadedPublications, renderBody } from './lib/writefreely'
import { excerpt } from './lib/excerpt'
import { longDate, minutes } from './lib/format'
import BookReader from './components/BookReader'
import Masthead from './components/Masthead'
import Footer from './components/Footer'
import Reveal from './components/Reveal'

function usePubs() {
  const [pubs, setPubs] = useState<Publication[] | null>(loadedPublications)
  const [error, setError] = useState('')
  useEffect(() => { if (!pubs) getPublications().then(setPubs).catch(e => setError(e.message)) }, [pubs])
  return { pubs, error }
}
const useTitle = (title: string) => useEffect(() => { document.title = title }, [title])
const keyOf = (e: EssayData) => `${e.alias}/${e.slug}`
const pathOf = (e: EssayData) => `/${e.alias}/${e.slug}`

function Notice({ title, children, back }: { title: string; children: ReactNode; back?: boolean }) {
  return <div className="notice" role="alert"><h2>{title}</h2><p>{children}</p>{back && <Link className="textlink" to="/">Home</Link>}</div>
}

function Meta({ essay, blog, className = '' }: { essay: EssayData; blog?: Publication; className?: string }) {
  return <p className={`side ${className}`}>{blog && <Link className="side-blog" to={`/catalog/${blog.alias}`}>{blog.title}</Link>}<time dateTime={essay.created}>{longDate(essay.created)}</time><span>{minutes(essay.body)} min read</span></p>
}

function Lead({ essay, blog }: { essay: EssayData; blog?: Publication }) {
  return (
    <article className="lead ledger" aria-labelledby="lead-title">
      <h2 id="lead-title" className="lead-title">{essay.title}</h2>
      <Meta essay={essay} blog={blog} />
      <p className="lead-excerpt">{excerpt(essay.body, 260)}</p>
      <Link className="btn stretch" to={pathOf(essay)}>Read the post<span className="sr">: {essay.title}</span><ArrowRight aria-hidden="true" weight="light" /></Link>
    </article>
  )
}

function Row({ essay, level }: { essay: EssayData; level: 'h3' | 'h4' }) {
  const T = level
  return (
    <article className="row ledger">
      <T className="row-title part"><Link className="stretch" to={pathOf(essay)}>{essay.title}</Link></T>
      <Meta essay={essay} className="part" />
      <p className="row-excerpt part">{excerpt(essay.body)}</p>
    </article>
  )
}

function WakeNote() {
  return useWaking() ? <p className="wake-note" role="status">Waking the server after a quiet spell. This can take up to a minute.</p> : null
}

function Skeleton() {
  return (
    <div className="skeleton" role="status" aria-label="Loading posts">
      <WakeNote />
      <div className="lead ledger"><span className="bar bar--title" /><span className="bar bar--meta" /><span className="bar bar--text" /></div>
      {[0, 1, 2].map(i => <div className="row ledger" key={i}><span className="bar bar--row" /><span className="bar bar--meta" /><span className="bar bar--text" /></div>)}
    </div>
  )
}

/** One square cover per blog; title and category sit below it. */
function Catalog() {
  const { pubs, error } = usePubs()
  const site = useSite()
  useTitle(`Catalog · ${site.name}`)
  if (error) return <Notice title="The catalog could not be loaded">{error}</Notice>
  if (!pubs) return <><WakeNote /><ul className="tiles skeleton" role="status" aria-label="Loading blogs">{[0, 1, 2].map(i => <li key={i}><span className="bar bar--tile" /></li>)}</ul></>
  return (
    <section className="catalog" aria-labelledby="catalog-title">
      <h2 id="catalog-title" className="contents-title">Catalog</h2>
      <ul className="tiles">
        {pubs.map((p, i) => (
          <Reveal as="li" key={p.alias} delay={i % 4}>
            <Link className="tile part" to={`/catalog/${p.alias}`}>
              <span className="tile-cover" aria-hidden="true"><span className="tile-initial">{p.title.charAt(0)}</span><span className="tile-count">{p.essays.length}</span></span>
              <span className="tile-title">{p.title}</span>
              <span className="tile-kind">{p.kind}<span className="sr">, {p.essays.length} posts</span></span>
            </Link>
          </Reveal>
        ))}
      </ul>
    </section>
  )
}

function Archive() {
  const { pubs, error } = usePubs()
  const [q, setQ] = useState('')
  const { alias = '' } = useParams()
  const site = useSite()
  useTitle(site.name)
  const scoped = useMemo(() => (pubs ?? []).filter(p => !alias || p.alias === alias), [pubs, alias])
  const all = useMemo(() => scoped.flatMap(p => p.essays), [scoped])
  const latest = useMemo(() => [...all].sort((a, b) => +new Date(b.created) - +new Date(a.created))[0], [all])
  const index = useMemo(() => {
    const m = new MiniSearch({ fields: ['title', 'body', 'tags'], idField: 'id', searchOptions: { prefix: true, fuzzy: 0.2 } })
    m.addAll(all.map(e => ({ id: keyOf(e), title: e.title, body: e.body, tags: e.tags.join(' ') })))
    return m
  }, [all])

  if (error) return <Notice title="The posts could not be loaded">{error}</Notice>
  if (!pubs) return <Skeleton />
  if (alias && scoped.length === 0) return <Notice title="Blog not found" back>This blog is not in the catalog.</Notice>
  if (pubs.every(p => p.essays.length === 0)) return <Notice title="Nothing is published yet">Publish a post in WriteFreely and it will appear here.</Notice>

  const searching = q.trim().length > 0
  const hits = searching ? new Set(index.search(q).map(r => r.id as string)) : null
  const groups = scoped
    .map(p => ({ ...p, essays: p.essays.filter(e => (hits ? hits.has(keyOf(e)) : keyOf(e) !== (latest && keyOf(latest)))) }))
    .filter(g => g.essays.length)
  const multi = scoped.length > 1

  return (
    <>
      {alias && <nav className="crumb" aria-label="Breadcrumb"><Link className="textlink" to="/catalog">Catalog</Link><span aria-hidden="true"> / </span><span aria-current="page">{scoped[0].title}</span></nav>}
      {all.length === 0 && <p className="empty">This blog has no posts yet.</p>}
      {!searching && latest && <Lead key={keyOf(latest)} essay={latest} blog={alias ? undefined : scoped.find(p => p.alias === latest.alias)} />}
      {(searching || groups.length > 0) && (
        <section className="contents" aria-labelledby="contents-title">
          <Reveal className="ledger contents-head">
            <h2 id="contents-title" className="contents-title part">{searching ? 'Results' : 'Earlier posts'}</h2>
            <div className="search part">
              <label htmlFor="q" className="sr">Search posts</label>
              <input id="q" type="search" autoComplete="off" placeholder="Search posts" value={q} onChange={e => setQ(e.target.value)} />
            </div>
          </Reveal>
          {searching && groups.length === 0 && <p className="empty">No post matches “{q}”.</p>}
          {groups.map(g => (
            <div key={g.alias}>
              {multi && <h3 className="group-title">{g.title}</h3>}
              <ol className="rows">
                {g.essays.map((e, i) => <Reveal as="li" key={keyOf(e)} delay={i % 4}><Row essay={e} level={multi ? 'h4' : 'h3'} /></Reveal>)}
              </ol>
            </div>
          ))}
        </section>
      )}
    </>
  )
}

function EssayPage() {
  const { alias, slug } = useParams()
  const { pubs, error } = usePubs()
  const [plain, setPlain] = useState(false)
  const blog = pubs?.find(p => p.alias === alias)
  const essay = blog?.essays.find(e => e.slug === slug)
  const site = useSite()
  useTitle(essay ? `${essay.title} · ${site.name}` : site.name)
  if (error) return <Notice title="The post could not be loaded" back>{error}</Notice>
  if (!pubs) return <div className="cover"><WakeNote /><div className="book-skeleton" role="status" aria-label="Loading post" /></div>
  if (!essay) return <Notice title="Post not found" back>This link may be old. Go back to the full list.</Notice>
  const html = renderBody(essay.body)
  return (
    <article className="essay">
      <h1 className="essay-title">{essay.title}</h1>
      <div className="ledger essay-body">
        <div className="essay-side">
          <Meta essay={essay} blog={blog} />
          <button type="button" className="linkbtn" onClick={() => setPlain(p => !p)}>{plain ? 'Show book view' : 'Show plain text'}</button>
        </div>
        <div className="essay-main">
          {plain ? <div className="plain" dangerouslySetInnerHTML={{ __html: html }} /> : <BookReader key={keyOf(essay)} html={html} title={essay.title} />}
        </div>
      </div>
    </article>
  )
}

function Layout() {
  const { pathname } = useLocation()
  const browsing = pathname === '/' || pathname.startsWith('/catalog')
  // Home, Catalog and a blog keep the reader's place; only opening or leaving a post starts at the top.
  useEffect(() => { window.scrollTo(0, 0) }, [browsing])
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <Masthead compact={!browsing} />
      <main id="main" className="shell" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Archive key="home" />} />
          <Route path="/catalog" element={<Catalog />} />
          <Route path="/catalog/:alias" element={<Archive key="blog" />} />
          <Route path="/:alias/:slug" element={<EssayPage />} />
          <Route path="*" element={<Notice title="Page not found" back>There is nothing at this address.</Notice>} />
        </Routes>
      </main>
      <Footer />
    </>
  )
}

export default function App() {
  return <BrowserRouter><Layout /></BrowserRouter>
}

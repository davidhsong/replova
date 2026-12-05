import Link from 'next/link'
import { pilotContext, checked } from '@/lib/pilot/access'
import { categories, activeSites, scoped } from '@/lib/businessKnowledge'
import { Editor } from './Editor'
import styles from './Knowledge.module.css'
import { DirectorySection, DirectoryViews } from '@/components/dashboard/workspace/WorkspaceDirectory'
export const metadata = { title: 'Business knowledge' }
type Item = {
  id: string
  title: string
  category: string
  date: string
  status: string
  location: string
  href: string
}
export default async function Knowledge({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; add?: string; page?: string }>
}) {
  const owner = await pilotContext(),
    sites = activeSites(owner),
    params = await searchParams,
    admin = owner.admin,
    w = owner.workspace.id
  if (params.add === '1')
    return (
      <section className={styles.view}>
        <Link href="/dashboard/knowledge">← Business knowledge</Link>
        <h1>
          Add <em>knowledge</em>
        </h1>
        <Editor workspace={w} categories={categories} sites={sites} />
      </section>
    )
  const q = (params.q ?? '').trim().slice(0, 120),
    pattern = '%' + q.replace(/[\\%_]/g, '\\$&') + '%',
    page = Math.min(1000, Math.max(1, Math.floor(Number(params.page)) || 1)),
    size = 20,
    offset = (Math.floor(page) - 1) * size
  const groups = [
    ...categories,
    'Locations',
    'Employee roles',
    'People and responsibilities',
    'Standard operating procedures',
    'Business Playbooks',
  ]
  const chosen = params.category ?? ''
  let records = admin
    .from('operating_source_directory')
    .select('id,title,category,date,status,href,location_id')
    .eq('workspace_id', w)
    .or(scoped(owner))
    .ilike('title', pattern)
  if (chosen) records = records.eq('category', chosen)
  const rows =
    checked(
      await records
        .order('date', { ascending: false, nullsFirst: false })
        .order('category')
        .order('id')
        .range(offset, offset + size),
    ) ?? []
  const items: Item[] = rows.map((r) => ({
    ...r,
    location: sites.find((l) => l.id === r.location_id)?.name ?? 'All locations',
  }))
  const url = (n: number) =>
    '/dashboard/knowledge?' + new URLSearchParams({ q, category: chosen, page: String(n) })
  return (
    <section className={styles.view}>
      <header>
        <div>
          <h1>
            Business <em>knowledge</em>
          </h1>
          <p>Operating guidance and source records for {owner.workspace.name}.</p>
        </div>
        <Link className={styles.primary} href="/dashboard/knowledge?add=1">
          Add knowledge
        </Link>
      </header>
      <details className={styles.explainer} data-disclosure>
        <summary>How business knowledge is used</summary>
        <p>Save policies, training, approved messages, and operating guidelines here. Replova uses the relevant records to ground investigations, answers, and draft playbooks in how your business operates.</p>
      </details>
      <DirectoryViews label="Knowledge collections" sliding views={[
        { href: '/dashboard/knowledge' + (q ? '?' + new URLSearchParams({ q }) : ''), label: 'All sources', current: !chosen },
        ...categories.map(category => ({
          href: '/dashboard/knowledge?' + new URLSearchParams({ q, category }),
          label: category,
          current: chosen === category,
        })),
      ]} />
      <div key={chosen} className={styles.results}>
      <DirectorySection
        title="Source directory"
        tools={
          <form className={styles.filters}>
            <input
              aria-label="Search source names"
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Search source names…"
            />
            <select name="category" aria-label="Category" defaultValue={chosen}>
              <option value="">All categories</option>
              {groups.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <button>Filter sources</button>
          </form>
        }
      >
        <div className={styles.scroll}>
          <table>
            <thead>
              <tr>
                {['Source', 'Category', 'Status', 'Location', 'Date'].map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.slice(0, size).map((i) => (
                <tr key={i.id}>
                  <th>
                    <Link href={i.href}>{i.title}</Link>
                  </th>
                  <td>{i.category}</td>
                  <td>{i.status}</td>
                  <td>{i.location}</td>
                  <td>{i.date ? i.date.slice(0, 10) : 'Unavailable'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!items.length && <p className={styles.directoryEmpty}>No matching sources.</p>}
      </DirectorySection>
      </div>
      <nav>
        {page > 1 && <Link href={url(page - 1)}>Previous page</Link>}{' '}
        {items.length > size && <Link href={url(page + 1)}>Next page</Link>}
      </nav>
    </section>
  )
}

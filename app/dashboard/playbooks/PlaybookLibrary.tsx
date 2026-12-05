import { SavedSources } from '@/components/dashboard/evidence/SavedSources'
import { CitationButton } from '@/components/dashboard/evidence/CitationButton'
import Link from 'next/link'
import { randomUUID } from 'node:crypto'
import { notFound } from 'next/navigation'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { DirectorySection, DirectoryViews } from '@/components/dashboard/workspace/WorkspaceDirectory'
import { Card, styles } from '@/components/dashboard/workspace/ViewParts'
import { FormButton } from '@/components/dashboard/workspace/FormButton'
import { activeSites } from '@/lib/businessKnowledge'
import { PLAYBOOK_CATEGORIES, isUuid } from '@/lib/playbook'
import type { LibraryEntry, LibrarySnapshot } from '@/lib/playbookOperating'
import { checked, pilotContext } from '@/lib/pilot/access'
import type { Query } from '@/lib/pilot/feedback'
import { dashboardUrl, feedbackScope } from '@/lib/workspaceFeedback'
import { issueDirectory } from '@/lib/recurringIssues'
import { draftFromIssue, reviewLibraryDraft } from './library-actions'
import { LibraryEditor } from './LibraryEditor'
import css from '../corrective-actions/Actions.module.css'

const path = '/dashboard/playbooks'
const url = (q: Query) => dashboardUrl(path, q)
const state = (status: string) =>
  status === 'active'
    ? 'Approved'
    : status === 'draft'
      ? 'Draft'
      : status === 'archived'
        ? 'Archived'
        : status
const approvalLabel = (status: string, approver: string | null) =>
  status === 'active' && !approver ? 'Approval unavailable' : state(status)
const pageNumber = (s?: string) => Math.max(1, Math.min(100000, parseInt(s || '1') || 1))
type Ctx = Awaited<ReturnType<typeof pilotContext>>

function Basis({ snap }: { snap: LibrarySnapshot }) {
  const b = snap.basis
  return b ? (
    <Card title="Draft evidence">
      <div className={css.stack}>
        <Link
          href={dashboardUrl('/dashboard/themes', {
            pattern: b.pattern,
            location: b.site,
            start: b.start,
            end: b.end,
          })}
        >
          {b.issue} ↗
        </Link>
        <SavedSources sources={b.sources} />
      </div>
    </Card>
  ) : null
}
function Instructions({ snap: s }: { snap: LibrarySnapshot }) {
  const r = s.operating
  return (
    <Card title="Operating instructions">
      <div className={css.stack}>
        {s.description && <p>{s.description}</p>}
        {s.objective && (
          <div>
            <h3>Objective</h3>
            <p>{s.objective}</p>
          </div>
        )}
        {r?.trigger && (
          <div>
            <h3>Trigger conditions</h3>
            <p>{r.trigger}</p>
          </div>
        )}
        <div>
          <h3>Procedure</h3>
          <ol>
            {s.steps.map((v, i) => (
              <li key={i}>{v}</li>
            ))}
          </ol>
        </div>
        {r?.requirements && (
          <div>
            <h3>Operational requirements</h3>
            <p>{r.requirements}</p>
          </div>
        )}
        <div>
          <h3>Actions and approvals</h3>
          <p>
            {r?.method || 'Any supported method'} · Corrective actions require owner approval. Provider
            outreach requires separate workflow authorization.
          </p>
        </div>
        {r?.restrictions && (
          <div>
            <h3>Restrictions</h3>
            <p>{r.restrictions}</p>
          </div>
        )}
        {r?.conflict && (
          <div>
            <h3>Policy conflict · action blocked</h3>
            <p>{r.conflict}</p>
          </div>
        )}
      </div>
    </Card>
  )
}

async function Detail({ ctx, q }: { ctx: Ctx; q: Query }) {
  const id = q.book!
  if (!isUuid(id)) notFound()
  const p = checked(
    await ctx.admin
      .from('playbook_library')
      .select('*')
      .eq('workspace_id', ctx.workspace.id)
      .eq('id', id)
      .maybeSingle<LibraryEntry>(),
  )
  if (!p) notFound()
  const number = q.version ? Number(q.version) : p.current_version
  if (!Number.isSafeInteger(number) || number < 1) notFound()
  const historical = number !== p.current_version
  const index = pageNumber(q.activityPage),
    historyPage = pageNumber(q.historyPage)
  let usage = ctx.admin.rpc('playbook_usage', {
    p_workspace: ctx.workspace.id,
    p_actor: ctx.account.auth_user_id,
    p_procedure: id,
  })
  if (historical) usage = usage.eq('version', number)
  const [v, versions, records, related] = await Promise.all([
    ctx.admin
      .from('playbook_versions')
      .select('snapshot,approved_by')
      .eq('workspace_id', ctx.workspace.id)
      .eq('procedure_id', id)
      .eq('version_number', number)
      .maybeSingle()
      .then(checked),
    ctx.admin
      .from('playbook_versions')
      .select('version_number,created_at,change_summary,approved_by,snapshot->>status')
      .eq('workspace_id', ctx.workspace.id)
      .eq('procedure_id', id)
      .order('version_number', { ascending: false })
      .range((historyPage - 1) * 10, historyPage * 10)
      .then(checked),
    usage
      .order('used_at', { ascending: false })
      .order('record_id')
      .range((index - 1) * 15, index * 15)
      .then(checked),
    !historical
      ? ctx.admin
          .from('playbook_library')
          .select('id,title,current_version')
          .eq('workspace_id', ctx.workspace.id)
          .neq('id', id)
          .eq('category', p.category)
          .eq('status', 'active')
          .not('approved_by', 'is', null)
          .or(p.site ? 'site.is.null,site.eq.' + p.site : 'site.is.null')
          .order('title')
          .limit(5)
          .then(checked)
      : [],
  ])
  if (!v) notFound()
  const s = v.snapshot as LibrarySnapshot
  const role = s.responsible_role_id
    ? checked(
        await ctx.admin
          .from('playbook_roles')
          .select('name,responsibilities')
          .eq('workspace_id', ctx.workspace.id)
          .eq('id', s.responsible_role_id)
          .maybeSingle(),
      )
    : null
  const names = activeSites(ctx)
  const loc = s.operating?.site
  if ([p.site,loc].some(site=>site && !names.some(l=>l.id===site))) notFound()
  const editor = url({ book: id, edit: '1' })
  return (
    <>
      <header className={css.head}>
        <div>
          <EditorialTitle
            level={1}
            lead={s.title.split(' ')[0]}
            accent={s.title.split(' ').slice(1).join(' ')}
          />
          <p>
            {s.category} ·{' '}
            {loc ? names.find((l) => l.id === loc)?.name || 'Inactive location' : 'All workspace locations'} ·
            Version {number}
            {historical ? ' · Historical version' : ''}
          </p>
        </div>
        {!q.edit && (
          <Link href={editor} className={styles.button}>
            Edit current version
          </Link>
        )}
      </header>
      <div className={css.layout}>
        <div className={css.column}>
          {q.edit && !historical ? (
            <Card title="Edit playbook">
              <div className={css.stack}>
                <LibraryEditor ctx={ctx} id={id} lock={p.lock_version} snapshot={s} />
              </div>
            </Card>
          ) : (
            <Instructions snap={s} />
          )}
          <CitationButton citation={{type:"procedure",id,version:number}}>Inspect version {number}</CitationButton>
          <Basis snap={s} />
          <Card title="Investigations and execution">
            <div className={css.stack}>
              {!records?.length && (
                <p>
                  No saved investigations, corrective actions or workflows reference{' '}
                  {historical ? 'this version' : 'this playbook'}.
                </p>
              )}
              {records
                ?.slice(0, 15)
                .map(
                  (r: {
                    kind: string
                    record_id: string
                    title: string
                    version: number
                    used_at: string
                    detail: string
                    href: string
                  }) => (
                    <article key={r.kind + r.record_id}>
                      <small>
                        {r.used_at.slice(0, 10)} · {r.kind} ·{' '}
                        <Link href={url({ book: id, version: String(r.version) })}>Version {r.version}</Link>
                      </small>
                      <h3>
                        <Link href={r.href}>{r.title} ↗</Link>
                      </h3>
                      <p>{r.detail}</p>
                    </article>
                  ),
                )}
              {index > 1 && <Link href={url({ ...q, activityPage: String(index - 1) })}>Earlier page</Link>}
              {records?.length > 15 && (
                <Link href={url({ ...q, activityPage: String(index + 1) })}>More activity</Link>
              )}
            </div>
          </Card>
        </div>
        <aside className={css.column}>
          <Card title="Operational status">
            <div className={css.stack}>
              <strong>
                {p.status === 'active' && p.approved_by
                  ? 'Approved version ' + p.current_version
                  : 'Current version ' + p.current_version + ' · ' + approvalLabel(p.status, p.approved_by)}
              </strong>
              {historical && <Link href={url({ book: id })}>View current instructions</Link>}
              {!historical && (
                <>
                  <p>
                    {p.owner_name} · {p.role_name || 'No designated role'}
                  </p>
                  {p.status === 'active' && p.approved_by && (
                    <Link
                      href={dashboardUrl('/dashboard/corrective-actions', {
                        new: '1',
                        procedure: id,
                        location: loc || 'all',
                      })}
                    >
                      Draft corrective action ↗
                    </Link>
                  )}
                  <Link
                    href={dashboardUrl('/dashboard/playbook', { workspace: ctx.workspace.id, procedure: id })}
                  >
                    Manage procedure and related tasks ↗
                  </Link>
                </>
              )}
            </div>
          </Card>
          {!!related?.length && (
            <Card title="Related procedures" description={'Approved in ' + p.category}>
              <div className={css.stack}>
                {related.map((r) => (
                  <Link key={r.id} href={url({ book: r.id, version: String(r.current_version) })}>
                    {r.title} · v{r.current_version}
                  </Link>
                ))}
              </div>
            </Card>
          )}
          {role && (
            <Card title="Roles and responsibilities">
              <div className={css.stack}>
                <strong>{role.name}</strong>
                <p>{role.responsibilities || 'No responsibilities recorded in the team directory.'}</p>
                <Link href="/dashboard/team">View current team directory</Link>
              </div>
            </Card>
          )}
          <Card title="Version history">
            <div className={css.stack}>
              {versions?.slice(0, 10).map((row) => (
                <div key={row.version_number}>
                  <Link href={url({ book: id, version: String(row.version_number) })}>
                    Version {row.version_number}
                  </Link>
                  <small>
                    {' '}
                    · {row.created_at.slice(0, 10)} · {approvalLabel(row.status, row.approved_by)}
                  </small>
                  <p>{row.change_summary}</p>
                </div>
              ))}
              {historyPage > 1 && (
                <Link href={url({ ...q, historyPage: String(historyPage - 1) })}>Newer versions</Link>
              )}
              {(versions?.length || 0) > 10 && (
                <Link href={url({ ...q, historyPage: String(historyPage + 1) })}>Older versions</Link>
              )}
            </div>
          </Card>
        </aside>
      </div>
    </>
  )
}

async function Proposal({ ctx, id }: { ctx: Ctx; id: string }) {
  if (!isUuid(id)) notFound()
  const row = checked(
    await ctx.admin
      .from('playbook_change_proposals')
      .select('*')
      .eq('workspace_id', ctx.workspace.id)
      .eq('id', id)
      .maybeSingle(),
  )
  if (!row) notFound()
  const s = row.proposed_snapshot as LibrarySnapshot
  if(s.operating?.site && !activeSites(ctx).some(l=>l.id===s.operating?.site)) notFound()
  return (
    <>
      <header className={css.head}>
        <div>
          <EditorialTitle level={1} lead="Proposed" accent="playbook" />
          <p>
            {s.title} · {row.status}
          </p>
        </div>
      </header>
      <div className={css.layout}>
        <div className={css.column}>
          <Instructions snap={s} />
          {row.status === 'pending' && row.proposal_kind === 'new_procedure' && (
            <Card title="Revise draft">
              <details className={css.stack}>
                <summary>Edit proposed instructions</summary>
                <LibraryEditor ctx={ctx} id={id} lock={row.lock_version} proposal snapshot={s} />
              </details>
            </Card>
          )}
        </div>
        <aside className={css.column}>
          <Card title="Approval">
            <div className={css.stack}>
              <p>{row.problem}</p>
              <p>{row.expected_benefit}</p>
              {row.proposal_kind === 'new_procedure' ? (
                (row.status === 'pending'
                  ? ['approve', 'reject']
                  : row.status === 'approved'
                    ? ['apply', 'reject']
                    : []
                ).map((d) => (
                  <form key={d} action={reviewLibraryDraft.bind(null, id, row.lock_version, d)}>
                    <FormButton primary={d !== 'reject'}>
                      {d === 'approve'
                        ? 'Approve proposal'
                        : d === 'reject'
                          ? 'Reject proposal'
                          : 'Apply approved version'}
                    </FormButton>
                  </form>
                ))
              ) : (
                <Link href="/dashboard/playbook?view=review">Review changes to existing procedure</Link>
              )}
              {row.status === 'approved' && (
                <p>
                  Approved for application. Agents use the procedure once the approved version is applied.
                </p>
              )}
              {row.status === 'applied' && (
                <Link href={url({ book: row.procedure_id })}>Open applied playbook</Link>
              )}
            </div>
          </Card>
          <Basis snap={s} />
        </aside>
      </div>
    </>
  )
}
async function Generate({ q }: { q: Query }) {
  const scope = await feedbackScope({
    ...q,
    location: q.location || 'all',
    range: q.range || (q.start ? 'custom' : '30'),
  })
  const all = (await issueDirectory(scope))
    .filter((i) => i.count >= 2 && (!q.pattern || i.pattern === q.pattern))
    .sort((a, b) => b.count - a.count)
  const page = pageNumber(q.page)
  return (
    <>
      <EditorialTitle level={1} lead="Draft from" accent="recurring feedback" />
      <Card
        title="Choose a recurring issue"
        description="Generate proposed instructions from original feedback, current guidance and previous corrective work."
      >
        <div className={css.stack}>
          {all.slice((page - 1) * 20, page * 20).map((i) => (
            <form
              key={i.location + i.pattern}
              className={css.filters}
              action={draftFromIssue.bind(
                null,
                { location: i.location, pattern: i.pattern, start: scope.start, end: scope.end },
                randomUUID(),
              )}
            >
              <div>
                <h3>{i.title}</h3>
                <p>
                  {scope.locations.find((l) => l.id === i.location)?.name} · {i.count} supporting submissions
                </p>
              </div>
              <FormButton>Generate draft</FormButton>
            </form>
          ))}
          {!all.length && (
            <p>
              No issue has two supporting submissions in this period. You can create a manual draft or review
              the evidence period in Recurring Issues.
            </p>
          )}
          {page > 1 && <Link href={url({ ...q, page: String(page - 1) })}>Previous</Link>}
          {all.length > page * 20 && <Link href={url({ ...q, page: String(page + 1) })}>Next</Link>}
          <Link href="/dashboard/themes">Browse recurring issues ↗</Link>
        </div>
      </Card>
    </>
  )
}
export async function PlaybookLibrary({ q }: { q: Query }) {
  const ctx = await pilotContext()
  const home = (
    <Link className={css.back} href={path}>
      ← Business playbooks
    </Link>
  )
  const notice = q.notice && (
    <p role="status" className={css.notice}>
      {q.notice}
    </p>
  )
  if (q.book || q.proposal || q.new || q.generate)
    return (
      <div className={styles.view}>
        {home}
        {notice}
        {q.book ? (
          <Detail ctx={ctx} q={q} />
        ) : q.proposal ? (
          <Proposal ctx={ctx} id={q.proposal} />
        ) : q.generate ? (
          <Generate q={q} />
        ) : (
          <>
            <EditorialTitle level={1} lead="New" accent="playbook" />
            <Card title="Draft instructions">
              <div className={css.stack}>
                <LibraryEditor ctx={ctx} />
              </div>
            </Card>
          </>
        )}
      </div>
    )
  const page = pageNumber(q.page),
    sites = activeSites(ctx)
  let read = ctx.admin
    .from('playbook_library')
    .select('id,title,category,site,owner_name,status,approved_by,current_version,updated_at', {
      count: 'exact',
    })
    .eq('workspace_id', ctx.workspace.id)
  if (q.location && q.location !== 'all') {
    if (!sites.some((l) => l.id === q.location)) notFound()
    read = read.or('site.is.null,site.eq.' + q.location)
  }
  if (q.category) read = read.eq('category', q.category)
  if (q.approval) read = read.eq('status', q.approval)
  if (q.approval === 'active') read = read.not('approved_by', 'is', null)
  const search = q.search?.trim().slice(0, 140)
  if (search) read = read.ilike('title', '%' + search.replace(/[\\%_]/g, '\\$&') + '%')
  const [result, proposals] = await Promise.all([
    read
      .order('updated_at', { ascending: false })
      .order('id')
      .range((page - 1) * 30, page * 30 - 1),
    ctx.admin
      .from('playbook_change_proposals')
      .select('id,proposed_snapshot,status')
      .eq('workspace_id', ctx.workspace.id)
      .in('status', ['pending', 'approved'])
      .order('updated_at', { ascending: false })
      .limit(5)
      .then(checked),
  ])
  const rows = checked(result) || []
  return (
    <div className={styles.view}>
      {notice}
      <header className={css.head}>
        <div>
          <EditorialTitle level={1} lead="Business" accent="playbooks" />
          <p>Operating procedures, responsibilities and approval boundaries.</p>
        </div>
        <Link className={styles.button + ' ' + styles.primary} href={url({ new: '1' })}>
          New playbook
        </Link>
      </header>
      <DirectoryViews label="Playbook library views" views={[
        { href: path, label: 'Business playbooks', current:true },
        { href: '/dashboard/playbook', label: 'Procedure library' },
        { href: '/dashboard/playbook?view=review', label: 'Review suggestions' },
        { href: '/dashboard/playbook?view=tasks', label: 'Team tasks' },
        { href: url({ view:'plans', location:q.location }), label: 'Corrective plans' },
        { href: url({ legacy:'1' }), label: 'Provider history' },
      ]} />
      <DirectorySection
        title="Procedure library"
        tools={
          <form className={css.filters}>
            <label>
              Search playbooks
              <input type="search" name="search" defaultValue={search} />
            </label>
            <label>
              Category
              <select name="category" defaultValue={q.category}>
                <option value="">All categories</option>
                {PLAYBOOK_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Location
              <select name="location" defaultValue={q.location}>
                <option value="all">All locations</option>
                {sites.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Approval status
              <select name="approval" defaultValue={q.approval}>
                <option value="">All statuses</option>
                {['draft', 'active', 'archived'].map((s) => (
                  <option key={s} value={s}>
                    {state(s)}
                  </option>
                ))}
              </select>
            </label>
            <button className={styles.button}>Apply filters</button>
          </form>
        }
      >
        <div className={css.scroll}>
          <table className={css.table}>
            <thead>
              <tr>
                {['Playbook and category', 'Location', 'Approval', 'Version', 'Owner', 'Updated'].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <th scope="row">
                    <Link href={url({ book: p.id })}>{p.title}</Link>
                    <small>{p.category}</small>
                  </th>
                  <td>
                    {p.site
                      ? sites.find((l) => l.id === p.site)?.name || 'Inactive location'
                      : 'All locations'}
                  </td>
                  <td>{approvalLabel(p.status, p.approved_by)}</td>
                  <td>v{p.current_version}</td>
                  <td>{p.owner_name}</td>
                  <td>{p.updated_at.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <div className={css.stack}>
            <h3>
              {search || q.category || q.approval ? 'No matching playbooks' : 'No playbooks in this view'}
            </h3>
            <p>Create a draft with the steps your team follows, or generate one from a recurring issue.</p>
          </div>
        )}
        <div className={css.footer}>
          <span>{result.count || 0} playbooks</span>
          {page > 1 && <Link href={url({ ...q, page: String(page - 1) })}>Previous</Link>}
          {(result.count || 0) > page * 30 && <Link href={url({ ...q, page: String(page + 1) })}>Next</Link>}
        </div>
      </DirectorySection>
      <div className={css.footer}>
        <Link href={url({ generate: '1', location: q.location })}>Draft from recurring feedback</Link>
      </div>
      {!!proposals?.length && (
        <Card title="Recent proposals">
          <div className={css.stack}>
            {proposals.map((p) => (
              <Link key={p.id} href={url({ proposal: p.id })}>
                {p.proposed_snapshot.title} · {p.status}
              </Link>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}

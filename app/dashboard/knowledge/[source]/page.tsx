import { CitationButton } from '@/components/dashboard/evidence/CitationButton'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { pilotContext, checked } from '@/lib/pilot/access'
import { activeSites, scoped, availability, categories } from '@/lib/businessKnowledge'
import { Editor } from '../Editor'
import styles from '../Knowledge.module.css'
import { isUuid } from '@/lib/playbook'
export default async function Detail({
  params,
  searchParams,
}: {
  params: Promise<{ source: string }>
  searchParams: Promise<{ version?: string; procedure?: string; role?: string }>
}) {
  const { source } = await params,
    q = await searchParams,
    owner = await pilotContext(),
    w = owner.workspace.id
  if (q.version && !/^[1-9][0-9]{0,8}$/.test(q.version)) notFound()
  const back = <Link href="/dashboard/knowledge">← Business knowledge</Link>
  if (source === 'role' && isUuid(q.role)) {
    const role = checked(
      await owner.admin
        .from('playbook_roles')
        .select('name,department,responsibilities,updated_at')
        .eq('workspace_id', w)
        .eq('id', q.role)
        .eq('active', true)
        .maybeSingle(),
    )
    if (!role) notFound()
    return (
      <section className={styles.view}>
        {back}
        <h1>{role.name}</h1>
        <p>
          Employee role · {role.department} · Updated {role.updated_at.slice(0, 10)}
        </p>
        <article className={styles.paper}>{role.responsibilities || 'No responsibilities recorded.'}</article>
        <Link href="/dashboard/team">Open team directory</Link>
      </section>
    )
  }
  if (source === 'procedure' && isUuid(q.procedure)) {
    const v = checked(
      await owner.admin
        .from('playbook_versions')
        .select('snapshot,version_number,created_at,approved_by')
        .eq('workspace_id', w)
        .eq('procedure_id', q.procedure)
        .eq('version_number', Number(q.version))
        .maybeSingle(),
    )
    if (!v) notFound()
    const current = checked(
      await owner.admin
        .from('playbook_library')
        .select('current_version,status,site')
        .eq('workspace_id', w)
        .eq('id', q.procedure)
        .single(),
    )
    if (!current) notFound()
    const p = v.snapshot
    if([current.site,p.operating?.site].some(site=>site && !activeSites(owner).some(l=>l.id===site))) notFound()
    return (
      <section className={styles.view}>
        {back}
        <h1>{p.title}</h1>
        <p>
          Procedure version {v.version_number} · Saved {v.created_at.slice(0, 10)}
          {' · '}
          {current.current_version !== v.version_number
            ? 'Superseded'
            : current.status === 'active'
              ? (v.approved_by ? 'Available to AI' : 'Approval unavailable')
              : current.status}
        </p>
        <article className={styles.paper}>
          <p>{p.description}</p>
          <p>{p.objective}</p>
          <ol>
            {(p.steps ?? []).map((s: string, i: number) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </article>
        <Link href={'/dashboard/playbooks?book='+q.procedure+'&version='+v.version_number}>Inspect operating boundaries and version history</Link>
        <Link href={'/dashboard/playbook?workspace=' + w + '&procedure=' + q.procedure}>
          Manage current procedure
        </Link>
        {v.approved_by && current.status==='active' && current.current_version===v.version_number && <Link href={'/dashboard/corrective-actions?new=1&procedure='+q.procedure+(p.operating?.site ? '&location='+p.operating.site : '')}>Draft corrective action</Link>}
      </section>
    )
  }
  if (!isUuid(source)) notFound()
  const base = () =>
    owner.admin
      .from('operating_knowledge_versions')
      .select('*')
      .eq('workspace_id', w)
      .eq('source_id', source)
      .or(scoped(owner))
  const latest = checked(await base().order('version', { ascending: false }).limit(1).maybeSingle())
  if (!latest) notFound()
  const row = q.version ? checked(await base().eq('version', Number(q.version)).maybeSingle()) : latest
  if (!row) notFound()
  const current = row.version === latest.version,
    status = current ? availability(row) : 'Superseded'
  return (
    <section className={styles.view}>
      {back}
      <h1>{row.title}</h1>
      <p>
        {row.category} · Version {row.version} · {status}
      </p>
      <dl className={styles.meta}>
        {Object.entries({
          'Operating topic': row.topic,
          Owner: owner.account.owner_email,
          Location: activeSites(owner).find((s) => s.id === row.location_id)?.name ?? 'All locations',
          Origin: row.origin,
          Effective: row.effective,
          Expires: row.expires ?? 'No expiry',
          'Last updated': row.updated_at.slice(0, 10),
          'AI availability': status === 'Approved' ? 'Available' : 'Excluded',
        }).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{String(v)}</dd>
          </div>
        ))}
      </dl>
      <CitationButton citation={{type:"knowledge",id:source,version:row.version}}>Inspect document version</CitationButton>
      <article className={styles.paper}>{row.body}</article>
      <nav>
        {row.version > 1 && <Link href={'?version=' + (row.version - 1)}>Previous version</Link>}{' '}
        {!current && <Link href={'/dashboard/knowledge/' + source}>Current version</Link>}
      </nav>
      {current && (
        <details className={styles.edit}>
          <summary>Edit, replace or archive</summary>
          <Editor
            key={row.version}
            workspace={w}
            row={row}
            sites={activeSites(owner)}
            categories={categories}
          />
        </details>
      )}
    </section>
  )
}

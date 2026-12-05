import { CitationButton } from '@/components/dashboard/evidence/CitationButton'
import { citationFromHref } from '@/lib/citations'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { catalog, operationalAgents, type AgentId } from '@/lib/operationalAgents'
import styles from '../Agents.module.css'
import { RecordPanel } from '@/components/dashboard/workspace/WorkspaceDirectory'
const time = (value: string) => new Date(value).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
export default async function AgentDetail({ params }: { params: Promise<{ agent: string }> }) {
  const { agent } = await params
  if (!Object.hasOwn(catalog, agent)) notFound()
  const spec = catalog[agent as AgentId],
    { agents } = await operationalAgents(),
    state = agents.find((r) => r.id === agent)!
  return (
    <section className={styles.view}>
      <Link href="/dashboard/agents">← Operational agents</Link>
      <h1>{spec.name}</h1>
      <p>{spec.purpose}</p>
      <div className={styles.filters}>
        <strong>{state.status}</strong>
        <Link href={spec.manage}>{spec.action} ↗</Link>
      </div>
      <div className={styles.detailLayout}>
      <section>
      <h2>Recent execution history</h2>
      {!state.runs.length && <p>No executions recorded in your accessible scope.</p>}
      {state.runs.map((r) => (
        <details className={styles.run} key={r.id}>
          <summary>
            {r.input || 'Rating without written feedback'} <small>{r.status}</small>
          </summary>
          <p>{spec.trigger}</p>
          {r.start && <p>Started {time(r.start)}</p>}
          {r.end && <p>Finished {time(r.end)}</p>}
          {r.event && <p>Step recorded {time(r.event)}</p>}
          <p>{r.result || 'Result pending.'}</p>
          {r.approval && <p>{r.approval}</p>}
          <CitationButton citation={agent==='investigation' ? {type:'investigation',id:r.id} : citationFromHref(r.href, r.revision)}>Inspect run source</CitationButton>{' '}
          <Link href={r.href}>Inspect evidence and outcome ↗</Link>
        </details>
      ))}
      </section>
      <RecordPanel label="Agent configuration">
      <dl className={styles.facts}>
        {[
          ['Execution type', spec.kind],
          ['Runs when', spec.trigger],
          ['Locations', state.locations.join(', ') || 'None configured'],
          ['Approval', spec.approval],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <details className={styles.policy}>
        <summary>Tools, sources and operating instructions</summary>
        <p>{spec.tools}</p>
        <p>{spec.sources}</p>
        <p>{spec.boundary}</p>
      </details>
      </RecordPanel>
      </div>
    </section>
  )
}

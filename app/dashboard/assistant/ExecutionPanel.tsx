import { CitationButton } from '@/components/dashboard/evidence/CitationButton'
import { sourceCitation } from '@/lib/citations'
import Link from 'next/link'
import type { AssistantTurn, Evidence } from '@/lib/assistantTypes'
import styles from './Workspace.module.css'

export function ExecutionPanel({
  actionContext,
  turn,
  scopeLabel,
  onClose,
  onApprove,
  approving,
}: {
  actionContext?: {thread:string;location:string}
  turn: AssistantTurn
  scopeLabel: string
  onClose: () => void
  onApprove: () => void
  approving: boolean
}) {
  const evidence: Evidence = turn.evidence
  const running = turn.status === 'generating' || turn.status === 'retrieving'
  return (
    <aside className={styles.panel} aria-label="Investigation details">
      <header>
        <h2>Investigation details</h2>
        <button aria-label="Close investigation details" onClick={onClose}>
          ×
        </button>
      </header>
      <small>{scopeLabel}</small>
      <section>
        <h3>Progress</h3>
        <Link href="/dashboard/agents/investigation">About this workflow</Link>
        <ul className={styles.progress}>
          <li>{turn.status === 'sending' ? 'Sending question' : 'Question submitted'}</li>
          {turn.status !== 'sending' && (
            <li>
              {turn.status === 'retrieving'
                ? 'Retrieving workspace evidence'
                : evidence.sources
                  ? 'Workspace evidence retrieved'
                  : 'Retrieval ended'}
            </li>
          )}
          {turn.status !== 'sending' && turn.status !== 'retrieving' && (
            <li>
              {turn.status === 'generating'
                ? 'Preparing answer'
                : turn.status === 'complete'
                  ? 'Answer saved'
                  : turn.status === 'stopped'
                    ? 'Generation stopped'
                    : 'Request interrupted'}
            </li>
          )}
        </ul>
      </section>
      {actionContext && turn.status==='complete' && <Link href={'/dashboard/corrective-actions?'+new URLSearchParams({...actionContext,new:'1',turn:turn.id})}>Draft corrective action ↗</Link>}
      {evidence.proposal && !running && turn.status === 'complete' && (
        <section>
          <h3>Corrective action</h3>
          <strong>{evidence.proposal.theme}</strong>
          <p>
            {evidence.proposal.count} supporting responses at {evidence.proposal.locationName}.
          </p>
          <div className={styles.evidenceLinks}>
            {evidence.proposal.feedbackUrl && (
              <a href={evidence.proposal.feedbackUrl}>View supporting feedback</a>
            )}
            {evidence.proposal.issueUrl && <a href={evidence.proposal.issueUrl}>Open related issue</a>}
          </div>
          {evidence.result ? (
            <>
              <p>Internal plan saved.</p>
              <div className={styles.evidenceLinks}>
                <a href={evidence.result.href}>Open corrective plan ↗</a>
                <a href={'/dashboard/playbooks/' + evidence.result.id}>Open workflow record ↗</a>
              </div>
            </>
          ) : (
            <>
              <p>
                Owner approval creates an internal plan. Provider outreach has a separate authorization step.
              </p>
              <button className={styles.primary} disabled={approving} onClick={onApprove}>
                {approving ? 'Saving plan…' : 'Approve and create plan'}
              </button>
            </>
          )}
        </section>
      )}
      {!!evidence.metrics?.length && (
        <section>
          <h3>Verified metrics</h3>
          <table>
            <caption>Selected and preceding periods</caption>
            <thead>
              <tr>
                <th>Metric</th>
                <th>Selected</th>
                <th>Prior</th>
              </tr>
            </thead>
            <tbody>
              {evidence.metrics.map((m) => (
                <tr key={m.label}>
                  <th>{m.label}</th>
                  <td>{m.current ?? '—'}</td>
                  <td>{m.previous ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {!!evidence.sources?.length && (
        <section>
          <h3>
            Sources <small>{evidence.sources.length}</small>
          </h3>
          {evidence.sources.map((s, i) => (
            <details key={s.href + i}>
              <summary>
                <small>{s.kind}</small>
                {s.label}
              </summary>
              <CitationButton citation={sourceCitation(s)} retrievedAt={s.retrievedAt}>Inspect source</CitationButton>
              {s.passage && <blockquote>{s.passage}</blockquote>}
              {s.href && <a href={s.href}>Open source ↗</a>}
            </details>
          ))}
        </section>
      )}
    </aside>
  )
}

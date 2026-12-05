import { WorkspacePlaybooks } from '@/components/dashboard/workspace/WorkspacePlaybooks'
import { PlaybookLibrary } from './PlaybookLibrary'
import type { Query } from '@/lib/pilot/feedback'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import styles from './WorkflowHistory.module.css'
import Link from 'next/link'
import { checked, pilotContext } from '@/lib/pilot/access'
import { statusText, type Book } from '@/lib/pilot/workflow'
import { saveQuarter } from '../pilot-actions'
import { Setup } from '../PilotSetup'
import { BookmarkLocation } from '../BookmarkLocation'
import { notFound } from 'next/navigation'
export default async function Playbooks({
  searchParams,
}: {
  searchParams: Promise<Query>
}) {
  const q = await searchParams
  if (!q.legacy) return q.view==='plans' || q.plan || q.theme || q.status || q.polarity
    ? <WorkspacePlaybooks query={{...q,view:'plans'}} /> : <PlaybookLibrary q={q}/>
  const { admin, workspace, locations, location: l } = await pilotContext()
  if (q.location && q.location !== 'all' && q.location !== l?.id) {
    const target = locations.find(site => site.workspace_id === workspace.id && site.id === q.location)
    if (!target) notFound()
    return <BookmarkLocation id={target.id} name={target.name} />
  }
  if (!l) return <Setup name={workspace.name} />
  const books = checked(
    await admin
      .from('issue_playbooks')
      .select('*')
      .eq('location_id', l.id)
      .is('archived_at', null)
      .order('created_at', { ascending: false })
      .returns<Book[]>(),
  )
  return (
    <div className={styles.history}>
      <header>
        <EditorialTitle level={1} lead="Provider" accent="history" />
        <p>{l.name} · {l.pilot_timezone}</p>
      </header>
      {q.notice && <p role="status">{q.notice}</p>}
      <section className={styles.records}>
        <header><h2>Saved workflows</h2><span>{books?.length ?? 0}</span></header>
        {books?.length ? <ul>{books.map(book => (
          <li key={book.id}><Link href={'/dashboard/playbooks/' + book.id}>
            <div><strong>{book.theme}</strong><small>{book.is_test && 'Test Playbook · '}{book.focus ? 'Issue plan' : 'Quarterly plan'} · Quarter starting {book.quarter_start}</small></div>
            <span>{statusText(book.state)}</span><b aria-hidden="true">↗</b>
          </Link></li>
        ))}</ul> : <p>Your saved plans will appear here with their evidence, activity and current step.</p>}
      </section>
      <section>
        <h2>Quarterly plan</h2>
        <p>
          A pattern needs at least two separate visits mentioning the same issue. Urgent recurring
          issues come first, followed by frequency.
        </p>
        <form action={saveQuarter.bind(null, l.id)}>
          <button>Start this quarter’s Playbook</button>
        </form>
      </section>
      <details>
        <summary>Test the workflow</summary>
        <p>
          Submit and analyze two test visits with a shared issue. Test Playbooks use simulated
          providers for every step.
        </p>
        <form action={saveQuarter.bind(null, l.id)}>
          <button name="test" value="1">
            Start a test Playbook
          </button>
        </form>
      </details>
      <Link href="/dashboard/workflows">Manage feedback workflows</Link>
      <Link href="/dashboard/playbook">Procedure library and team tasks</Link>
    </div>
  )
}

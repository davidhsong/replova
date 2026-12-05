import Link from 'next/link'
import { operationalAgents, catalog } from '@/lib/operationalAgents'
import Directory from './Directory'
import styles from './Agents.module.css'
export const metadata = { title: 'Operational agents' }
export default async function Agents() {
  const { agents, preferenceKey } = await operationalAgents()
  return (
    <section className={styles.view}>
      <header className={styles.directoryHeader}>
        <div>
          <h1>Operational <em>agents</em></h1>
          <p>Manage the systems that investigate feedback and carry out approved work.</p>
        </div>
        <Link className={styles.configure} href="/dashboard/workflows">Manage workflows</Link>
      </header>
      <Directory
        storageKey={preferenceKey}
        rows={agents.map(({ id, status, runs }) => ({ id, status, ...catalog[id], last: runs[0] }))}
      />
    </section>
  )
}

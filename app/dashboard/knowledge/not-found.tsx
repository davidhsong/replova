import Link from 'next/link'
import styles from './Knowledge.module.css'

export default function SourceUnavailable() {
  return (
    <section className={styles.view}>
      <h1>Source unavailable</h1>
      <p>This source or version is unavailable in the current workspace.</p>
      <Link href="/dashboard/knowledge">Return to business knowledge</Link>
    </section>
  )
}

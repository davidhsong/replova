'use client'

export default function DashboardError({ unstable_retry }: { unstable_retry: () => void }) {
  return <section className="pilot" role="alert">
    <h1>Dashboard unavailable</h1>
    <p>We could not load the workspace. Try again in a moment.</p>
    <button type="button" onClick={unstable_retry}>Retry</button>
  </section>
}

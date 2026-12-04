import Link from 'next/link'
import { notFound } from 'next/navigation'
import { pilotContext } from '@/lib/pilot/access'
import { inspectSources } from '@/lib/evidenceInspection'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { Card, styles } from '@/components/dashboard/workspace/ViewParts'

export default async function OriginalReview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [row] = await inspectSources(await pilotContext(), [{ type: 'review', id }])
  if (!row) notFound()
  return (
    <section className={styles.view}>
      <Link href="/dashboard/reviews">← Review center</Link>
      <EditorialTitle level={1} lead="Customer" accent="review" />
      <Card
        title={row.locationName}
        description={[row.metadata.Rating, row.stamp?.slice(0, 10)].filter(Boolean).join(' · ')}
      >
        <blockquote>{row.body || 'Rating without a written comment.'}</blockquote>
      </Card>
    </section>
  )
}

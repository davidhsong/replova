import PilotOverview from './PilotOverview'
import { CommandCenter } from '@/components/dashboard/workspace/CommandCenter'
import type { Query } from '@/lib/pilot/feedback'
import Reviews from './reviews/page'

export default async function Overview({
  searchParams,
}: {
  searchParams: Promise<Query>
}) {
  const query = await searchParams
  if (query.success) return <Reviews searchParams={searchParams} />
  if (query.legacy === '1') return <PilotOverview />
  return <CommandCenter query={query} />
}

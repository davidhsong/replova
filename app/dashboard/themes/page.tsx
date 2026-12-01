import type { Query } from '@/lib/pilot/feedback'
import { WorkspaceThemes } from '@/components/dashboard/workspace/WorkspaceThemes'

export default async function Themes({ searchParams }: { searchParams: Promise<Query> }) {
  return <WorkspaceThemes query={await searchParams} />
}

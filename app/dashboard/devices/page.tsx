import type { Query } from '@/lib/pilot/feedback'
import { WorkspaceDevices } from '@/components/dashboard/workspace/WorkspaceDevices'

export default async function Devices({ searchParams }: { searchParams: Promise<Query> }) {
  return <WorkspaceDevices query={await searchParams} />
}

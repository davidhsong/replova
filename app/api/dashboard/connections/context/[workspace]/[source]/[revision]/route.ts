import { approvedScope } from '@/lib/approvedDashboard'
import { dashboardConnectorCitation } from '@/lib/dashboardConnectorCitation'

export async function GET(request: Request, context: RouteContext<'/api/dashboard/connections/context/[workspace]/[source]/[revision]'>) {
  const scope = await approvedScope()
  return dashboardConnectorCitation(scope, request, await context.params)
}

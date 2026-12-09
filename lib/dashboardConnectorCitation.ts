import 'server-only'
import type { approvedScope } from './approvedDashboard'
import type { ContextRow } from './contextDrive'
import { connectorCitationResponse } from './connectorCitationResponse'
import { contextProviderAccess } from './contextRelease'
import { checked } from './pilot/access'
import { checkConnectorRows, connectorExternalLink } from './workspaceContext'

export function dashboardConnectorCitation(
  scope: Awaited<ReturnType<typeof approvedScope>>,
  request: Request,
  citation: { workspace: string | null; source: string; revision: string | null },
) {
  const { admin, workspace } = scope
  return connectorCitationResponse(request, citation, {
    workspace: workspace.id,
    find: async source => checked(await admin.from('context_sources').select('*')
      .eq('workspace_id', workspace.id).eq('id', source).eq('status', 'ready').maybeSingle<ContextRow>()),
    available: async row => {
      if ((row.provider === 'drive' || row.provider === 'gmail') && !(await contextProviderAccess(admin, workspace.id,
        { id: scope.user.id, email: scope.account.owner_email }, row.provider))) return false
      return (await checkConnectorRows(admin, workspace.id, [row])).length > 0
    },
    permalink: row => connectorExternalLink(admin, row),
    document: row => row.title+'\n\n'+(row.body||''),
  })
}

import { after, type NextRequest } from 'next/server'
import { approvedScope } from '@/lib/approvedDashboard'
import { isTrustedBrowserMutation } from '@/lib/browserMutation'
import { ConnectorError, drainDrive, driveConfigured, driveConnection, driveSelectionCookie, hashContext, readDriveSelection, startDrive, syncDriveNow, type ContextRow } from '@/lib/contextDrive'
import { checkConnectorRows, connectorExternalLink, contextSettings } from '@/lib/workspaceContext'
import { checked } from '@/lib/pilot/access'
import { isUuid } from '@/lib/playbook'
import { contextProviderAccess } from '@/lib/contextRelease'

export const maxDuration = 120
const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } })

export async function GET(request: Request) {
  const scope = await approvedScope()
  const params = new URL(request.url).searchParams
  if (params.get('workspace') !== scope.workspace.id) return json({ error: 'Workspace changed.' }, 409)
  const source = params.get('source')
  if (!source) return json(await contextSettings(scope))
  if (!isUuid(source)) return json({ error: 'Source unavailable.' }, 404)
  const row = checked(await scope.admin.from('context_sources').select('*')
    .eq('workspace_id', scope.workspace.id).eq('id', source).eq('status', 'ready').maybeSingle<ContextRow>())
  if (!row || params.get('revision') !== row.digest ||
    ((row.provider==='drive'||row.provider==='gmail') && !(await contextProviderAccess(scope.admin, scope.workspace.id,
      { id: scope.user.id, email: scope.account.owner_email }, row.provider))) ||
    !(await checkConnectorRows(scope.admin, scope.workspace.id, [row])).length)
    return json({ error: 'Source unavailable.' }, 404)
  const location = await connectorExternalLink(scope.admin, row)
  if (!location) return json({ error: 'Source unavailable.' }, 404)
  return new Response(null, {
    status: 303,
    headers: { Location: location, 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  })
}

export async function POST(request: NextRequest) {
  if (!isTrustedBrowserMutation(request, true) || !request.headers.get('content-type')?.startsWith('application/json'))
    return json({ error: 'Invalid request.' }, 403)
  const scope = await approvedScope()
  const raw = await request.text()
  if (raw.length > 16_000) return json({ error: 'Selection is too large.' }, 400)
  const body = await Promise.resolve().then(() => JSON.parse(raw)).catch(() => null)
  const { admin, workspace, user } = scope
  if (body?.workspace !== workspace.id) return json({ error: 'Workspace changed.' }, 409)
  try {
    if (body.action === 'remove' && isUuid(body.id)) {
      checked(await admin.from('context_sources').delete().eq('workspace_id', workspace.id).eq('id', body.id))
      return json({ saved: true })
    }
    if (body.action === 'disconnect') {
      checked(await admin.rpc('context_disconnect_drive', { w: workspace.id, actor: user.id }))
      return json({ saved: true })
    }
    if (!driveConfigured() || !(await contextProviderAccess(admin, workspace.id, { id: user.id, email: scope.account.owner_email }, 'drive')))
      return json({ error: 'Google Drive is unavailable for this workspace.' }, 503)
    if (body.action === 'connect') return json({ url: await startDrive(scope) })
    const conn = await driveConnection(admin, workspace.id)
    if (!conn || conn.expired) return json({ error: 'Reconnect the Google account.' }, 409)
    if (body.action === 'pick') {
      const url = await startDrive(scope, true)
      console.info(JSON.stringify({ event: 'drive_picker_started' }))
      return json({ url })
    }
    if (body.action === 'selection') {
      const selection = await readDriveSelection(scope, conn, request.cookies.get(driveSelectionCookie)?.value || '')
      if (!selection) return json({ error: 'This selection expired. Choose your Google Docs again.' }, 409)
      console.info(JSON.stringify({ event: 'drive_picker_review_loaded' }))
      return json(selection)
    }
    if (body.action === 'confirm' && typeof body.consent === 'string' && /^[A-Za-z0-9_-]{43}$/.test(body.consent)) {
      const added = checked(await admin.rpc('context_select_drive', { w: workspace.id, actor: user.id, consent: hashContext(body.consent) }))
      console.info(JSON.stringify({ event: 'drive_picker_confirmed', added }))
      after(() => drainDrive(admin, workspace.id, 2))
      return json({ added })
    }
    if (body.action === 'sync' && (body.id === undefined || isUuid(body.id))) {
      await syncDriveNow(admin, workspace.id, body.id)
      after(() => drainDrive(admin, workspace.id, 5))
      return json({ queued: true })
    }
    return json({ error: 'Choose a valid connection operation.' }, 400)
  } catch (error) {
    const message = error instanceof ConnectorError ? error.message :
      (error as {message?: string})?.message === 'Drive selection limit reached' ? 'This workspace can hold 50 Google Docs.' :
      'Google did not confirm the request. Check access and try again.'
    return json({ error: message }, 409)
  }
}

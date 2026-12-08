import { approvedScope } from '@/lib/approvedDashboard'
import { isTrustedBrowserMutation } from '@/lib/browserMutation'
import { calendarChoices, calendarConfigured, chooseCalendar, startCalendar, syncCalendar } from '@/lib/contextCalendar'
import { ConnectorError } from '@/lib/contextDrive'
import { checked } from '@/lib/pilot/access'

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } })

export async function POST(request: Request) {
  if (!isTrustedBrowserMutation(request, true) || !request.headers.get('content-type')?.startsWith('application/json'))
    return json({ error: 'Invalid request.' }, 403)
  const raw = await request.text()
  if (raw.length > 4000) return json({ error: 'Invalid request.' }, 400)
  const body = await Promise.resolve().then(() => JSON.parse(raw)).catch(() => null)
  const scope = await approvedScope()
  const {admin,user,workspace} = scope
  if (body?.workspace !== workspace.id) return json({ error: 'Workspace changed.' }, 409)
  try {
    if (body.action==='disconnect') {
      const saved = checked(await admin.rpc('context_calendar_disconnect',{w:workspace.id,actor:user.id}))
      return json({saved})
    }
    if (!calendarConfigured(workspace.id)) return json({error:'Google Calendar setup is pending.'},503)
    switch (body.action) {
      case 'connect': return json({url:await startCalendar(scope)})
      case 'choices': return json(await calendarChoices(scope))
      case 'select': {
        if (typeof body.id!=='string' || !body.id.trim()) break
        const selection = await chooseCalendar(scope,body.id)
        const synced = await syncCalendar(scope).catch(()=>false)
        return json({...selection,synced})
      }
      case 'remove': return json(await chooseCalendar(scope,null))
      case 'sync':
        return await syncCalendar(scope)?json({saved:true}):json({error:'Calendar access could not be verified.'},409)
    }
    return json({error:'Choose a valid connection operation.'},400)
  } catch (error) {
    return error instanceof ConnectorError ? json({error:error.message},409) : json({error:'Google Calendar could not be updated.'},502)
  }
}

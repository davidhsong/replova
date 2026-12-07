import { after } from 'next/server'
import { NextResponse } from 'next/server'
import { approvedScope } from '@/lib/approvedDashboard'
import { BASE_URL } from '@/lib/baseUrl'
import { drainDrive, driveSelectionCookie, driveSelectionPath, finishDrive } from '@/lib/contextDrive'
import { contextProviderAccess } from '@/lib/contextRelease'

export const maxDuration = 120
export async function GET(request: Request) {
  const scope = await approvedScope()
  const allowed = await contextProviderAccess(scope.admin, scope.workspace.id, { id: scope.user.id, email: scope.account.owner_email }, 'drive')
  const { outcome, reason, selection } = allowed
    ? await finishDrive(scope, new URL(request.url).searchParams)
      .catch(() => ({ outcome: 'error', reason: 'unexpected_callback_failure', selection: undefined }))
    : { outcome: 'error', reason: 'workspace_release_unavailable', selection: undefined }
  console.info(JSON.stringify({ event: 'drive_callback', outcome, reason }))
  if (outcome === 'connected') after(() => drainDrive(scope.admin, scope.workspace.id, 5))
  const target = new URL('/dashboard/connections', BASE_URL)
  target.searchParams.set('drive', outcome)
  const response = NextResponse.redirect(target, { status: 303, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
  if (selection) response.cookies.set(driveSelectionCookie, selection, {
    path: driveSelectionPath, maxAge: 600, httpOnly: true, sameSite: 'lax', secure: target.protocol === 'https:',
  })
  return response
}

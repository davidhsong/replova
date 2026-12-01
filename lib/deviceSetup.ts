import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { dashboardOwnership } from '@/lib/dashboardOwnership'
import { createClient } from '@/utils/supabase/server'
import { deviceSetupOrigin, digestDeviceToken, isDeviceSecret } from './deviceSetupSecrets'
import { devicePublicPath, deviceSetupTestCookie, phoneSetupCookie, type DeviceDraft } from './deviceSetupModel'
import { getSupabaseAdmin } from './supabase'

export async function deviceSetupContext() {
  const context = await dashboardOwnership()
  const workspaceIds = context.workspaces.map(w => w.id)
  const locations = context.restaurants.filter(l => l.active && l.workspace_id && workspaceIds.includes(l.workspace_id))
  return { ...context, workspaceIds, locations }
}

export const setupFields = 'id,product,claim_digest,workspace_id,location_id,placement,written_at,verified_at,test_expires,observed_at'
export type SetupRow = {
  id: string
  product: DeviceDraft['product']
  claim_digest: string | null
  workspace_id: string
  location_id: string
  placement: string
  written_at: string | null
  verified_at: string | null
  test_expires: string | null
  observed_at: string | null
}
type SetupContext = Awaited<ReturnType<typeof deviceSetupContext>>

export const setupLocation = (context: SetupContext, id: string) => context.locations.find(l => l.id === id)
export function deviceDraft(context: SetupContext, row: SetupRow): DeviceDraft | null {
  const location = setupLocation(context, row.location_id)
  if (!location || location.workspace_id !== row.workspace_id) return null
  return describeDevice(row, location.name)
}

export function describeDevice(row: SetupRow, location: string): DeviceDraft {
  return {
    id: row.id, product: row.product, packaged: Boolean(row.claim_digest),
    locationId: row.location_id, location, placement: row.placement,
    written: Boolean(row.written_at), verified: Boolean(row.verified_at),
    publicUrl: deviceSetupOrigin() + (row.claim_digest ? '/t/' + row.id : devicePublicPath(row.id,row.placement)),
  }
}

export async function savedDevice(context: SetupContext, id: string) {
  const { data, error } = await context.admin.from('tap_device_setups').select(setupFields)
    .eq('id', id).in('workspace_id', context.workspaceIds).maybeSingle<SetupRow>()
  if (error) throw error
  return data && deviceDraft(context, data) ? data : null
}

export async function readDeviceChallenge(context: SetupContext) {
  const token = (await cookies()).get(deviceSetupTestCookie)?.value
  if (!token || !isDeviceSecret(token)) return null
  const digest = digestDeviceToken(token)
  const { data: row, error } = await context.admin.from('tap_device_setups').select(setupFields)
    .eq('test_digest', digest).eq('test_user', context.user.id)
    .in('workspace_id', context.workspaceIds).maybeSingle<SetupRow>()
  if (error) throw error
  return row && deviceDraft(context, row) ? {
    row, digest, active: Boolean(row.test_expires && Date.parse(row.test_expires) > Date.now()),
  } : null
}

export async function observeDeviceTap(placard: string) {
  const jar = await cookies()
  const token = jar.get(deviceSetupTestCookie)?.value
  if (!token || !isDeviceSecret(token)) return null
  const phone = jar.get(phoneSetupCookie)?.value
  if (phone && isDeviceSecret(phone)) {
    const { data, error } = await getSupabaseAdmin().rpc('tap_device_phone_test', {
      p_phone:digestDeviceToken(phone),p_test:digestDeviceToken(token),p_tapped:placard,p_confirm:false,
    })
    if (error) throw error
    if (data) return data as 'matched' | 'wrong' | 'expired'
  }
  const { data: { user } } = await createClient(jar).auth.getUser()
  if (!user?.email_confirmed_at) return null
  const { data, error } = await getSupabaseAdmin().rpc('tap_device_observe', {
    p_user: user.id, p_digest: digestDeviceToken(token), p_tapped: placard,
  })
  if (error) throw error
  return data as 'matched' | 'wrong' | 'expired' | null
}

function claimSignature(context: SetupContext, body: string) {
  return createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('replova-device-claim:' + context.user.id + ':' + body).digest('hex')
}
export function issueClaimGrant(context: SetupContext, digest: string) {
  const body = digest + '.' + (Date.now() + 30 * 60 * 1000)
  return body + '.' + claimSignature(context, body)
}
export function readClaimGrant(context: SetupContext, grant: string) {
  const match = /^([a-f0-9]{64})\.(\d{13})\.([a-f0-9]{64})$/.exec(grant)
  if (!match || Number(match[2]) <= Date.now()) return null
  const signature = claimSignature(context, match[1] + '.' + match[2])
  return timingSafeEqual(Buffer.from(match[3], 'hex'), Buffer.from(signature, 'hex')) ? match[1] : null
}

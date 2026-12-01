'use server'

import { randomBytes } from 'node:crypto'
import QRCode from 'qrcode'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ACTIVE_LOCATION_COOKIE } from '@/lib/activeLocation'
import { isUuid } from '@/lib/playbook'
import { deviceSetupOrigin, digestDeviceToken, isDeviceSecret, normalizeDeviceClaim } from '@/lib/deviceSetupSecrets'
import { deviceDraft, deviceSetupContext, issueClaimGrant, readClaimGrant, readDeviceChallenge, savedDevice, setupFields, setupLocation, type SetupRow } from '@/lib/deviceSetup'
import { deviceDirectoryUrl, deviceSetupPath, deviceSetupTestCookie, deviceSetupTransfer, deviceSetupWindow, type DeviceDraft, type DeviceProduct } from '@/lib/deviceSetupModel'

type Result<T> = (T & { error?: never }) | ({ error: string } & Partial<Record<keyof T, never>>)
type Lookup = { draft: DeviceDraft; product?: never; grant?: never } | { draft?: never; product: DeviceProduct; grant: string }

const problem = (error: string) => ({ error })
const unavailable = () => problem('This device setup is unavailable. Open Live Devices and try again.')
const future = () => new Date(Date.now() + deviceSetupWindow * 1000).toISOString()

export async function deviceSetupDrafts() {
  const context = await deviceSetupContext()
  const { data, error } = await context.admin.from('tap_device_setups').select(setupFields)
    .in('workspace_id', context.workspaceIds).is('verified_at', null).order('created_at', { ascending: false })
    .returns<SetupRow[]>()
  if (error) throw error
  return {
    drafts: data.flatMap(row => {
      const draft = deviceDraft(context, row)
      return draft ? [draft] : []
    }),
    locations: context.locations.map(l => ({ id: l.id, name: l.name })),
  }
}

export async function findPackagedDevice(code: string): Promise<Result<Lookup>> {
  const context = await deviceSetupContext()
  const candidate = normalizeDeviceClaim(code)
  const digest = digestDeviceToken(candidate.slice(0, 100))
  const { data, error } = await context.admin.rpc('tap_device_lookup', {
    p_account: context.account.id, p_workspaces: context.workspaceIds, p_claim: digest,
  })
  if (error) throw error
  const row = data?.[0] as { id: string | null; product: DeviceProduct } | undefined
  if (row && !row.id) return problem('Too many setup code attempts. Try again in ten minutes.')
  if (!row?.id) return problem('We couldn’t find an available device with that code. Check the card and try again.')
  const saved = await savedDevice(context, row.id)
  // An already assigned unit must resume its original placement.
  if (saved) return { draft: deviceDraft(context, saved)! }
  return { product: row.product, grant: issueClaimGrant(context, digest) }
}

export async function saveDevicePlacement(input: {
  location: string; request: string; product: DeviceProduct; placement: string; grant?: string
}): Promise<Result<{ draft: DeviceDraft }>> {
  const context = await deviceSetupContext()
  const location = setupLocation(context, input.location)
  const placement = input.placement.trim()
  if (!location?.workspace_id || !placement || placement.length > 100 || !isUuid(input.request) ||
      !['Tap', 'Dot'].includes(input.product)) return problem('Choose a location and enter a placement name.')
  const claim = input.grant ? readClaimGrant(context, input.grant) : null
  if (input.grant && !claim) return problem('This setup code session expired. Go back and enter the code again.')
  const { data: id, error } = await context.admin.rpc('tap_device_save', {
    p_workspace: location.workspace_id, p_workspaces: context.workspaceIds, p_location: location.id,
    p_request: input.request, p_claim: claim, p_product: input.product, p_placement: placement,
  })
  if (error) throw error
  const row = id && await savedDevice(context, id)
  return row ? { draft: deviceDraft(context, row)! } : unavailable()
}

export async function deviceSetupStatus(id: string): Promise<Result<{ draft: DeviceDraft; expires: string | null }>> {
  const context = await deviceSetupContext()
  const row = isUuid(id) && await savedDevice(context, id)
  if (!row) return unavailable()
  return { draft: deviceDraft(context, row)!, expires: row.test_expires }
}

export async function issueDeviceHandoff(id: string): Promise<Result<{ url: string; qr: string; expires: string }>> {
  const context = await deviceSetupContext()
  const row = isUuid(id) && await savedDevice(context, id)
  if (!row || row.verified_at) return unavailable()
  const token = randomBytes(32).toString('base64url')
  const expires = future()
  const url = deviceSetupOrigin() + deviceSetupTransfer + '#handoff=' + token
  const qr = await QRCode.toDataURL(url, { margin: 3, width: 360, errorCorrectionLevel: 'M' })
  const { data, error } = await context.admin.from('tap_device_setups')
    .update({ handoff_digest: digestDeviceToken(token), handoff_expires: expires, phone_digest:null, phone_expires:null })
    .eq('id', id).eq('workspace_id', row.workspace_id).is('verified_at', null).select('id').maybeSingle()
  if (error) throw error
  return data ? { url, qr, expires } : unavailable()
}

async function redeemDeviceHandoff(token: string): Promise<Result<{ draft: DeviceDraft }>> {
  if (!isDeviceSecret(token)) return unavailable()
  const context = await deviceSetupContext()
  const { data: id, error } = await context.admin.rpc('tap_device_redeem', {
    p_workspaces: context.workspaceIds, p_digest: digestDeviceToken(token),
  })
  if (error) throw error
  const row = id && await savedDevice(context, id)
  return row ? { draft: deviceDraft(context, row)! } : problem('This link expired, was already used, or belongs to a different workspace. Get a fresh link from Live Devices.')
}

export async function markDeviceLinkWritten(id: string): Promise<Result<{ ok: true }>> {
  const context = await deviceSetupContext()
  const row = isUuid(id) && await savedDevice(context, id)
  if (!row || row.claim_digest) return unavailable()
  if (!row.written_at && !row.verified_at) {
    const { error } = await context.admin.from('tap_device_setups').update({ written_at: new Date().toISOString() })
      .eq('id', id).eq('workspace_id', row.workspace_id).is('written_at', null)
    if (error) throw error
  }
  return { ok: true }
}

export async function startDeviceTapTest(id: string): Promise<Result<{ expires: string }>> {
  const context = await deviceSetupContext()
  const row = isUuid(id) && await savedDevice(context, id)
  if (!row || row.verified_at || (!row.claim_digest && !row.written_at)) return unavailable()
  const token = randomBytes(32).toString('base64url')
  const expires = future()
  const { data, error } = await context.admin.from('tap_device_setups').update({
    test_digest: digestDeviceToken(token), test_user: context.user.id,
    test_expires: expires, observed_at: null,
  }).eq('id', id).eq('workspace_id', row.workspace_id).is('verified_at', null).select('id').maybeSingle()
  if (error) throw error
  if (!data) return unavailable()
  ;(await cookies()).set(deviceSetupTestCookie, token, {
    path: '/', httpOnly: true, sameSite: 'lax',
    secure: deviceSetupOrigin().startsWith('https:'), maxAge: deviceSetupWindow + 5 * 60,
  })
  return { expires }
}

export async function confirmDeviceTap(id: string) {
  const context = await deviceSetupContext()
  const challenge = await readDeviceChallenge(context)
  if (challenge?.row.id === id) {
    const { data: confirmed, error } = await context.admin.rpc('tap_device_confirm', {
      p_workspace: challenge.row.workspace_id, p_user: context.user.id, p_digest: challenge.digest,
    })
    if (error) throw error
    if (confirmed) {
      ;(await cookies()).delete(deviceSetupTestCookie)
      redirect(deviceSetupPath + '?setup=' + confirmed)
    }
  }
  redirect(deviceSetupTransfer + '/confirm?result=expired')
}

export async function stageDeviceTransfer(kind: string, value: string) {
  if (!(kind === 'handoff' && isDeviceSecret(value)) &&
      !(kind === 'claim' && /^[A-F0-9-]{20,24}$/.test(value))) return unavailable()
  const jar = await cookies()
  jar.set('replova-device-transfer', kind + ':' + value, {
    path: deviceSetupPath, httpOnly: true, sameSite: 'lax', maxAge: deviceSetupWindow,
    secure: deviceSetupOrigin().startsWith('https:'),
  })
  return { ok: true }
}

export async function completeDeviceTransfer(): Promise<Result<Lookup>> {
  await deviceSetupContext()
  const jar = await cookies()
  const value = jar.get('replova-device-transfer')?.value
  if (!value) return problem('This setup link is no longer available. Open it again or use your setup code.')
  const [kind, token] = value.split(':')
  const result = kind === 'claim' ? await findPackagedDevice(token) : await redeemDeviceHandoff(token)
  jar.set('replova-device-transfer', '', { path: deviceSetupPath, maxAge: 0 })
  return result
}

export async function viewAddedDevice(id: string) {
  const context = await deviceSetupContext()
  const row = isUuid(id) && await savedDevice(context, id)
  if (!row || !row.verified_at) return unavailable()
  ;(await cookies()).set(ACTIVE_LOCATION_COOKIE, row.location_id, { httpOnly: true, sameSite: 'lax', path: '/' })
  redirect(deviceDirectoryUrl(id, row.location_id))
}

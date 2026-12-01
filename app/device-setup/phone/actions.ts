'use server'

import { randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { readPhoneSetup } from '@/lib/devicePhoneSetup'
import { deviceSetupTestCookie, deviceSetupWindow, phoneSetupCookie, phoneSetupPath, phoneSetupWindow } from '@/lib/deviceSetupModel'
import { deviceSetupOrigin, digestDeviceToken, isDeviceSecret } from '@/lib/deviceSetupSecrets'
import { getSupabaseAdmin } from '@/lib/supabase'
import { createClient } from '@/utils/supabase/server'

const expired = 'This phone setup is unavailable. Scan a fresh link from Live Devices.'
const cookieOptions = () => ({
  path:'/', httpOnly:true, sameSite:'lax' as const, secure:deviceSetupOrigin().startsWith('https:'),
})

export async function openPhoneSetup(token: string) {
  if (typeof token !== 'string' || !isDeviceSecret(token)) return { error:expired }
  const jar = await cookies()
  const {data:{user}, error:authError} = await createClient(jar).auth.getUser()
  if (authError && authError.name !== 'AuthSessionMissingError' &&
      (authError.name === 'AuthRetryableFetchError' || (authError.status ?? 0) >= 500))
    return { error:'Could not open setup. Try scanning the link again.' }
  const phone = randomBytes(32).toString('base64url')
  const {data,error} = await getSupabaseAdmin().rpc('tap_device_phone_redeem',{
    p_handoff:digestDeviceToken(token),p_phone:digestDeviceToken(phone),p_user:user?.id ?? null,
  })
  if (error) throw error
  if (data === 'packaged') return { packaged:true }
  if (data !== 'phone') return { error:expired }
  jar.set(phoneSetupCookie,phone,{ ...cookieOptions(), maxAge:phoneSetupWindow })
  jar.delete(deviceSetupTestCookie)
  return { phone:true }
}

export async function savePhoneWrite() {
  const phone = await readPhoneSetup()
  if (!phone || phone.draft.verified) return { error:expired }
  if (phone.draft.written) return { ok:true }
  const now = new Date().toISOString()
  const {data,error} = await phone.admin.from('tap_device_setups').update({written_at:now})
    .eq('id',phone.row.id).eq('phone_digest',phone.digest).gt('phone_expires',now)
    .is('verified_at',null).select('id').maybeSingle()
  if (error) throw error
  return data ? { ok:true } : { error:expired }
}

export async function startPhoneTapTest() {
  const phone = await readPhoneSetup()
  if (!phone || !phone.draft.written || phone.draft.verified) return { error:expired }
  const token = randomBytes(32).toString('base64url')
  const {data,error} = await phone.admin.from('tap_device_setups').update({
    test_digest:digestDeviceToken(token),test_user:phone.owner,
    test_expires:new Date(Date.now()+deviceSetupWindow*1000).toISOString(),observed_at:null,
  }).eq('id',phone.row.id).eq('phone_digest',phone.digest).gt('phone_expires',new Date().toISOString())
    .is('verified_at',null).select('id').maybeSingle()
  if (error) throw error
  if (!data) return { error:expired }
  phone.jar.set(deviceSetupTestCookie,token,{ ...cookieOptions(), maxAge:deviceSetupWindow+300 })
  return { ok:true }
}

export async function confirmPhoneTap(id: string) {
  const phone = await readPhoneSetup()
  const test = phone?.jar.get(deviceSetupTestCookie)?.value
  if (phone && id === phone.row.id && test && isDeviceSecret(test)) {
    const {data,error} = await phone.admin.rpc('tap_device_phone_test',{
      p_phone:phone.digest,p_test:digestDeviceToken(test),p_tapped:id,p_confirm:true,
    })
    if (error) throw error
    if (data === id) {
      phone.jar.delete(deviceSetupTestCookie)
      redirect(phoneSetupPath)
    }
  }
  redirect(phoneSetupPath + '?test=expired')
}

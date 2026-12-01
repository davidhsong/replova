import 'server-only'
import { cookies } from 'next/headers'
import { describeDevice, setupFields, type SetupRow } from '@/lib/deviceSetup'
import { phoneSetupCookie } from '@/lib/deviceSetupModel'
import { digestDeviceToken, isDeviceSecret } from '@/lib/deviceSetupSecrets'
import { getSupabaseAdmin } from '@/lib/supabase'

type PhoneRow = SetupRow & {
  test_digest:string | null
  restaurants:{ name:string; active:boolean; workspace_id:string } | null
  business_workspaces:{ name:string; status:string; accounts:{ auth_user_id:string | null } | null } | null
}
export async function readPhoneSetup() {
  const jar = await cookies()
  const token = jar.get(phoneSetupCookie)?.value
  if (!token || !isDeviceSecret(token)) return null
  const digest = digestDeviceToken(token)
  const admin = getSupabaseAdmin()
  const {data:row,error} = await admin.from('tap_device_setups')
    .select(setupFields + ',test_digest,restaurants(name,active,workspace_id),business_workspaces(name,status,accounts(auth_user_id))')
    .eq('phone_digest',digest).gt('phone_expires',new Date().toISOString())
    .is('claim_digest',null).maybeSingle<PhoneRow>()
  if (error) throw error
  const business = row?.business_workspaces
  const location = row?.restaurants
  const owner = business?.accounts?.auth_user_id
  if (!row || !location?.active || location.workspace_id !== row.workspace_id ||
      business?.status !== 'active' || !owner) return null
  return { admin, jar, row, digest, owner, business:business.name, draft:describeDevice(row,location.name), testActive:Boolean(row.test_expires && Date.parse(row.test_expires)>Date.now()) }
}

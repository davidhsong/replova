import 'server-only'
import { BASE_URL } from './baseUrl'
import type { ContextAdmin } from './contextDrive'

type Provider = 'drive' | 'gmail'
type Owner = { id: string | null; email: string }

const productionDatabase = 'https://rxapxrlkfjpauounengo.supabase.co'
const productionOrigin = 'https://www.replova.app'

function productionRelease(provider: Provider) {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== productionDatabase && BASE_URL !== productionOrigin)
    return 'nonproduction'
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== productionDatabase || BASE_URL !== productionOrigin)
    return 'disabled'
  return provider === 'drive' ? process.env.CONTEXT_DRIVE_RELEASE : process.env.CONTEXT_GMAIL_RELEASE
}

export function contextProviderEnabled(provider: Provider) {
  const mode = productionRelease(provider)
  return mode === 'nonproduction' || mode === 'founder' || mode === 'approved' || mode === 'owner'
}

export async function contextProviderAccess(admin: ContextAdmin, workspace: string, owner: Owner, provider: Provider) {
  const mode = productionRelease(provider)
  if (mode === 'nonproduction') return true
  if (!owner.id || !contextProviderEnabled(provider)) return false
  if (mode === 'owner') {
    const { data, error } = await admin.rpc('context_owner', { w: workspace, actor: owner.id })
    return !error && data === true
  }
  const founder = process.env.CONTEXT_CONNECTOR_FOUNDER_EMAIL?.trim().toLowerCase()
  if (founder && founder === owner.email.toLowerCase()) return true
  if (mode !== 'approved') return false
  const { data, error } = await admin.from('business_access_applications').select('id')
    .eq('applicant_id', owner.id).eq('state', 'active')
    .eq('workspace_id', workspace).maybeSingle()
  return !error && !!data
}

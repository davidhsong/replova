import 'server-only'
import { createHash } from 'node:crypto'
import { cookies } from 'next/headers'
import { createClient } from '@/utils/supabase/server'
import { getSupabaseAdmin } from './supabase'

export const invitationCookie = 'replova-business-invite'
export const invitationMaxAge = 7 * 86400

export const businessStates = ['pending', 'declined', 'approved', 'active'] as const
export type BusinessApplication = {
  id: string
  applicant_id: string
  email: string
  business_name: string
  business_url: string
  connection: string
  state: typeof businessStates[number]
  submitted_at: string
  decision_note: string | null
  invite_sent_at: string | null
  invite_expires_at: string | null
  workspace_id: string | null
}

export function invitationHash(token: unknown) {
  return typeof token === 'string' && /^[\w-]{43}$/.test(token)
    ? createHash('sha256').update(token).digest('hex') : null
}

export async function businessIdentity() {
  const jar = await cookies()
  const { data: { user }, error } = await createClient(jar).auth.getUser()
  if (error && error.name !== 'AuthSessionMissingError' && (!error.status || error.status >= 500)) throw error
  return { jar, user: user?.email_confirmed_at && user.email ? user : null }
}

export function isBusinessAccessAdmin(email: string | undefined) {
  const approved = process.env.BUSINESS_ACCESS_ADMIN_EMAIL?.trim().toLowerCase()
  return !!approved && email?.trim().toLowerCase() === approved
}

export const applicationColumns = 'id,applicant_id,email,business_name,business_url,connection,state,submitted_at,decision_note,invite_sent_at,invite_expires_at,workspace_id'

export async function verifiedInvitation(user: { id: string; email?: string }, token: unknown) {
  const hash = invitationHash(token)
  if (!hash || !user.email) return null
  const { data, error } = await getSupabaseAdmin().from('business_access_applications').select(applicationColumns)
    .eq('applicant_id', user.id).eq('email', user.email.toLowerCase()).eq('invite_hash', hash).maybeSingle<BusinessApplication>()
  if (error) throw error
  if (data?.state === 'active') return data
  return data?.state === 'approved' && Date.parse(data.invite_expires_at ?? '') > Date.now() ? data : null
}

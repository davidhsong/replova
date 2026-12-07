import 'server-only'

import type { User } from '@supabase/supabase-js'
import { getSupabaseAdmin } from '@/lib/supabase'
import type { Plan } from '@/lib/planLimits'

export type ReplovaAccount = {
  id: string
  owner_email: string
  auth_user_id: string | null
  plan: Plan
  stripe_customer_id: string | null
  terms_accepted_at: string | null
  created_at: string
}

export async function getAccountForAuthUser(
  admin: ReturnType<typeof getSupabaseAdmin>,
  user: Pick<User, 'id' | 'email'>,
  { provision = true } = {},
): Promise<ReplovaAccount | null> {
  const { data: accountById, error: idError } = await admin
    .from('accounts')
    .select('id, owner_email, auth_user_id, plan, stripe_customer_id, terms_accepted_at, created_at')
    .eq('auth_user_id', user.id)
    .maybeSingle<ReplovaAccount>()

  if (idError) throw idError
  if (accountById) return accountById
  if (!user.email || !provision) return null

  const { error: provisionError } = await admin.rpc('provision_replova_account_workspace', {
    p_auth_user_id: user.id,
    p_verified_email: user.email,
    p_workspace_name: 'My workspace',
  })
  if (provisionError) throw provisionError
  const { data, error } = await admin.from('accounts')
    .select('id, owner_email, auth_user_id, plan, stripe_customer_id, terms_accepted_at, created_at')
    .eq('auth_user_id', user.id).maybeSingle<ReplovaAccount>()
  if (error) throw error
  return data
}

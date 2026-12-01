import 'server-only'
import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { safeRedirectPath } from '@/lib/safeRedirect'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { getAccountForAuthUser } from '@/lib/accountAccess'
import { getSupabaseAdmin } from '@/lib/supabase'
import { ACTIVE_LOCATION_COOKIE } from '@/lib/activeLocation'

// React cache lasts for one server render. No identity or location crosses requests.
export const dashboardIdentity = cache(async () => {
  const [jar, requestHeaders] = await Promise.all([cookies(), headers()])
  const {data:{user}, error} = await createClient(jar).auth.getUser()
  if (error && (error.name === 'AuthRetryableFetchError' || (error.status ?? 0) >= 500))
    throw new Error('Unable to verify the session.')
  if (!user?.email || !user.email_confirmed_at) {
    const next = safeRedirectPath(requestHeaders.get('x-replova-return'))
    redirect('/signin?' + new URLSearchParams({ next }))
  }
  return { user, jar }
})

export const dashboardOwnership = cache(async () => {
  const { user, jar } = await dashboardIdentity()
  const admin = getSupabaseAdmin()
  const account = await getAccountForAuthUser(admin,user)
  if (!account || account.auth_user_id !== user.id) redirect('/onboard/workspace')
  const [owned, sites] = await Promise.all([
    admin.from('business_workspaces').select('id,name,status').eq('account_id',account.id).order('created_at'),
    admin.from('restaurants').select('id,name,active,created_at,pilot_timezone,workspace_id').eq('owner_email',account.owner_email).order('created_at'),
  ])
  if (owned.error || sites.error) throw new Error('Unable to load this workspace.')
  const restaurants=sites.data
  let workspaces=owned.data.filter(row=>row.status === 'active')
  if (!owned.data.length) {
    const created = await admin.rpc('provision_replova_account_workspace', {
      p_auth_user_id:user.id, p_verified_email:user.email, p_workspace_name:'My workspace',
    })
    if (created.error) throw new Error('Unable to initialize the workspace.')
    const verified = await admin.from('business_workspaces').select('id,name,status')
      .eq('account_id',account.id).eq('status','active').order('created_at')
    if (verified.error) throw new Error('Unable to load the new workspace.')
    workspaces = verified.data
  }
  const activeId=jar.get(ACTIVE_LOCATION_COOKIE)?.value
  const selectedLocation=restaurants.find(s=>s.active && s.id===activeId) ?? restaurants.find(s=>s.active)
  const workspace=workspaces.find(w=>w.id===selectedLocation?.workspace_id) ?? workspaces[0]
  if (!workspace) redirect('/onboard/workspace')
  return {admin,user,account,workspaces,restaurants,selectedLocation,workspace}
})

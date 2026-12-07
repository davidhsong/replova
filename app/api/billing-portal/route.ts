import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { getSupabaseAdmin } from '@/lib/supabase'
import { BASE_URL } from '@/lib/baseUrl'
import { billingModificationsEnabled, getStripe } from '@/lib/stripe'

export async function GET() {
  if (!billingModificationsEnabled()) redirect('/dashboard/billing?billing_error=unavailable')
  const cookieStore = await cookies()
  const supabase = createClient(cookieStore)

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/signin')

  // stripe_customer_id lives on the accounts table now
  const { data: account } = await getSupabaseAdmin()
    .from('accounts')
    .select('stripe_customer_id')
    .eq('owner_email', user.email!)
    .maybeSingle()

  if (!account?.stripe_customer_id) redirect('/dashboard')

  const session = await getStripe().billingPortal.sessions.create({
    customer: account.stripe_customer_id,
    return_url: `${BASE_URL}/dashboard/billing`,
  })

  redirect(session.url)
}

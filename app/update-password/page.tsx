import { cookies } from 'next/headers'
import { AccountForm } from '@/components/auth/AccountForm'
import { authScreens } from '@/lib/authScreens'
import { createClient } from '@/utils/supabase/server'
import { PublicPagePanel } from '@/components/marketing/PublicPagePanel'
import { cache } from 'react'

export const viewport = { interactiveWidget: 'resizes-content' } as const
type Props = { searchParams: Promise<{ mode?: string }> }
const getScreen = cache(async (change: boolean) => {
  const {
    data: { user },
  } = await createClient(await cookies()).auth.getUser()
  return user?.email_confirmed_at ? (change ? 'change' : 'reset') : 'needsReset'
})
export async function generateMetadata({ searchParams }: Props) {
  return {
    title: authScreens[await getScreen((await searchParams).mode === 'change')][0],
    robots: { index: false, follow: false },
  }
}
export default async function ChoosePassword({ searchParams }: Props) {
  return <PublicPagePanel><AccountForm mode={await getScreen((await searchParams).mode === 'change')} /></PublicPagePanel>
}

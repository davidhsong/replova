import { notFound } from 'next/navigation'
import { AccountForm } from '@/components/auth/AccountForm'
import { authScreens, type AuthScreen } from '@/lib/authScreens'
import { safeRedirectPath } from '@/lib/safeRedirect'

type Props = {
  params: Promise<{ task: string }>
  searchParams: Promise<{ next?: string; purpose?: string }>
}
function screen(task: string) {
  const mode = (Object.keys(authScreens) as AuthScreen[]).find(
    (key) => authScreens[key][1] === '/signin/' + task,
  )
  if (!mode) notFound()
  return mode
}
export async function generateMetadata({ params }: Props) {
  const mode = screen((await params).task)
  return {
    title: authScreens[mode][0],
    robots: { index: false, follow: false },
  }
}
export default async function AuthTask({ params, searchParams }: Props) {
  const mode = screen((await params).task),
    query = await searchParams
  return (
    <AccountForm
      key={mode}
      mode={mode}
      next={safeRedirectPath(query.next)}
      purpose={query.purpose}
    />
  )
}

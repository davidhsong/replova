export const metadata = {title:'Choose a new password',robots:{index:false,follow:false}}

import { AccountForm } from '@/components/auth/AccountForm'

export default function ChoosePassword() {
  return <AccountForm initialMode="update" />
}

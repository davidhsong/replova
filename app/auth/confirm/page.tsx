import type { Metadata } from 'next'
import ConfirmSignup from './ConfirmSignup'

export const metadata: Metadata = {
  title: 'Confirm your email',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default function ConfirmPage() {
  return <ConfirmSignup />
}

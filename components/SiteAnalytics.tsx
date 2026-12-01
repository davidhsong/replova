'use client'

import { GoogleAnalytics } from '@next/third-parties/google'
import { usePathname } from 'next/navigation'

export function SiteAnalytics({ gaId }: { gaId: string }) {
  const path = usePathname()
  return path.startsWith('/auth/') ? null : <GoogleAnalytics gaId={gaId} />
}

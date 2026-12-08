import type { ReactNode } from 'react'
import { publicNavigation } from '@/lib/publicPagePanel'

export async function PublicPagePanel({ children }: { children: ReactNode }) {
  return <>
    <link rel="stylesheet" href="/v5/landing-redesign.css" precedence="public-panel" />
    <link rel="stylesheet" href="/v5/public-page-panel.css" precedence="public-panel" />
    <div className="public-page-frame">
      <div dangerouslySetInnerHTML={{ __html: await publicNavigation(true) }} />
      <div className="public-page-panel">
        <a className="public-panel-close" href="/" aria-label="Close panel">×</a>
        <div className="public-page-scroll panel-scroll" tabIndex={-1}>{children}</div>
      </div>
    </div>
  </>
}

'use client'

import Link from 'next/link'
import { useEffect, type ReactNode } from 'react'
import { trackIndustry } from './industryAnalytics'

export function IndustryPageView({ industry }: { industry: string }) {
  useEffect(() => { trackIndustry('industry_page_view', industry) }, [industry])
  return null
}

export function IndustryDemoLink({ industry, className, children, ...props }: {
  industry?: string; className?: string; children: ReactNode; tabIndex?: number; onClick?: () => void
}) {
  return <Link {...props} className={className} href={industry ? '/demo?industry=' + industry : '/demo'}
    onClick={() => { trackIndustry('demo_cta_click', industry); props.onClick?.() }}>
    {children}
  </Link>
}

export function DemoCta(props: { industry?: string; tabIndex?: number; onClick?: () => void }) {
  return (
    <IndustryDemoLink {...props} className="btn btn-primary lp-demo-cta">
      <span className="lp-demo-label">
        <span>Request a demo</span>
        <span aria-hidden="true">Request a demo</span>
      </span>
    </IndustryDemoLink>
  )
}

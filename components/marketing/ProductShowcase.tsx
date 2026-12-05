'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useId, useState } from 'react'
import tap from '@/app/products/replova-tap/replova-tap-display.png'
import { NavItemIcon, type NavIconName } from './NavItemIcon'

const features = [
  { title: 'Tap-to-feedback', icon: 'tap', text: 'Give customers a private place to leave a rating or a comment, right where the experience happens.', image: tap, alt: 'Freestanding Replova Tap placard in a silver stand', href: '/products/replova-tap' },
  { title: 'Feedback analysis', icon: 'reply', text: 'Read original customer comments alongside the themes identified by analysis. Filter by rating, location or device to review the evidence.', image: '/workspace-showcase/feedback-inbox.webp', alt: 'Feedback inbox with ratings, original comments and theme labels', href: '/products/replova-core' },
  { title: 'Recurring issues', icon: 'research', text: 'Follow a repeated concern back to the original comments and the locations where customers raised it.', image: '/workspace-showcase/recurring-issues.webp', alt: 'Ranked recurring issues and the customer comments behind a selected issue', href: '/products/replova-core' },
  { title: 'Business knowledge', icon: 'document', text: 'Keep operating procedures, responsibilities and version history together. See which instructions are active and which changes need review.', image: '/workspace-showcase/business-knowledge.webp', alt: 'Sample active customer handoff procedure in the Replova procedure library', href: '/products/replova-core' },
  { title: 'Business playbooks', icon: 'guide', text: 'Keep approved procedures, proposed changes and team tasks together. Review the evidence before choosing a fix.', image: '/workspace-showcase/business-playbooks.webp', alt: 'Replova playbook library with suggested plans from sample customer feedback', href: '/dashboard-preview' },
  { title: 'Command center', icon: 'trend', text: 'Compare ratings, feedback volume and recurring concerns across the dates and locations you choose.', image: '/workspace-showcase/command-center.webp', alt: 'Replova sample feedback analytics and trend chart', href: '/dashboard-preview' },
] satisfies { title: string; icon: NavIconName; text: string; image: typeof tap | string; alt: string; href: string }[]

export function ProductShowcase() {
  const [selected, setSelected] = useState(0)
  const id = useId()
  const feature = features[selected]
  return (
    <div className="product-explorer">
      <div className="feature-controls" aria-label="Product capabilities">
        {features.map((item, index) => {
          const isOpen = index === selected
          const panelId = `${id}-panel-${index}`
          return (
            <div className="feature-option" key={item.title} data-selected={isOpen}>
              <button type="button" aria-controls={panelId} aria-expanded={isOpen} aria-disabled={isOpen}
                onClick={() => setSelected(index)}>
                <NavItemIcon name={item.icon} />
                <span>{item.title}</span>
                <span aria-hidden="true">{isOpen ? '−' : '+'}</span>
              </button>
              <div id={panelId} className="feature-panel" inert={!isOpen} aria-hidden={!isOpen}>
                <div className="feature-panel-clip">
                  <div className="feature-explanation">
                    <p>{item.text}</p>
                    <Link href={item.href}>Explore {item.title.toLowerCase()} <span aria-hidden="true">↗</span></Link>
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>
      <figure data-photo={selected === 0}>
        <div className="feature-preview" key={feature.title}>
          <Image src={feature.image} width={1000} height={630} sizes="(max-width: 760px) 90vw, 55vw" alt={feature.alt} />
        </div>
        {selected !== 0 && <figcaption>Sample Replova workspace</figcaption>}
      </figure>
    </div>
  )
}

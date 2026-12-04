'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import tap from '@/app/products/replova-tap/replova-tap-display.png'
import { NavItemIcon, type NavIconName } from './NavItemIcon'

const features = [
  { title: 'Tap-to-feedback', icon: 'tap', text: 'Give customers a private place to leave a rating or a comment, right where the experience happens.', image: tap, alt: 'Freestanding Replova Tap at a customer counter', href: '/products/replova-tap' },
  { title: 'Recurring issues', icon: 'research', text: 'Follow a repeated concern back to the original comments and the locations where customers raised it.', image: '/tap-showcase/issues.png', alt: 'Sample issue with supporting feedback about pickup shelves', href: '/products/replova-core' },
  { title: 'Business playbooks', icon: 'guide', text: 'Keep approved procedures, proposed changes and team tasks together. Review the evidence before choosing a fix.', image: '/product-showcase/business-playbooks-focus.png', alt: 'Replova procedure for service status updates', href: '/dashboard-preview' },
  { title: 'Command center', icon: 'trend', text: 'Compare ratings, feedback volume and recurring concerns across the dates and locations you choose.', image: '/product-showcase/feedback-analytics-focus.png', alt: 'Replova sample feedback analytics and trend chart', href: '/dashboard-preview' },
] satisfies { title: string; icon: NavIconName; text: string; image: typeof tap | string; alt: string; href: string }[]

export function ProductShowcase() {
  const [selected, setSelected] = useState(0)
  const feature = features[selected]
  return <div className="product-explorer">
    <div className="feature-controls" aria-label="Product capabilities">
      {features.map((item, index) => <button type="button" key={item.title} aria-controls="feature-visual"
        aria-pressed={index === selected} onClick={() => setSelected(index)}>
        <NavItemIcon name={item.icon} /><span>{item.title}</span><span aria-hidden="true">↗</span>
      </button>)}
      <p>{feature.text}</p><Link href={feature.href}>Explore {feature.title.toLowerCase()} <span aria-hidden="true">→</span></Link>
    </div>
    <figure id="feature-visual" data-photo={selected === 0} key={feature.title}>
      <Image src={feature.image} width={1000} height={630} sizes="(max-width: 760px) 90vw, 55vw" alt={feature.alt} />
      {selected !== 0 && <figcaption>Sample workspace</figcaption>}
    </figure>
  </div>
}

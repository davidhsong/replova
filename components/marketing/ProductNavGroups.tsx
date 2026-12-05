import { productGroups } from '@/lib/marketingNavigation'
import { NavDestination } from './NavDestination'
import { NavItemIcon } from './NavItemIcon'

export function ProductNavGroups({ mobile = false, onSelect }: { mobile?: boolean; onSelect?: () => void }) {
  const groups = mobile ? productGroups : [
    ...productGroups,
    { label: 'Explore', links: [
      ['Dashboard demo', 'Try a sample workspace.', '/dashboard-preview', 'trend'],
      ['Product walkthrough', 'See how Replova works for your business.', '/demo', 'calendar'],
    ] as const },
  ]
  return <div className="product-nav-groups">
    {groups.map(({ label, links }) => (
      <div className="product-nav-group" role="group" aria-label={label} key={label}>
        <span className="product-nav-label" aria-hidden="true">{label}</span>
        {links.map(([name, description, href, icon]) => (
          <NavDestination href={href} key={href} onClick={onSelect}>
            <NavItemIcon name={icon} className={mobile ? 'mobile-marketing-submenu-icon' : undefined} />
            <span><strong>{name}</strong><small>{description}</small></span>
          </NavDestination>
        ))}
      </div>
    ))}
  </div>
}

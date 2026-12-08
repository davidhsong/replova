export const navItemPaths = {
  guide: 'M5 3h14v18H5z M8 8l1 1 2-3 M13 8h3 M8 14l1 1 2-3 M13 14h3',
  reply: 'M4 5.5h16v10H9l-5 4v-14Z M8 9h8M8 12h5',
  research: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z M15 15l5 5 M7 10h6M10 7v6',
  cup: 'M5 7h14 M6 7l2 14h8l2-14 M12 7l2-5h4 M9 12h6',
  bed: 'M3 4v16 M3 15h18v5 M3 8h6a2 2 0 0 1 2 2v2H3 M11 9h7a3 3 0 0 1 3 3v3',
  building: 'M3 21h18 M5 21V3h10v18 M15 9h4v12 M8 7h1m2 0h1 M8 11h1m2 0h1 M8 15h1m2 0h1 M9 21v-3h2v3',
  utensils: 'M4 3v5a3 3 0 0 0 6 0V3 M7 3v18 M18 3c-3 2-4 6-4 10h4 M18 3v18',
  bag: 'M5 9h14l-1 11H6L5 9Z M8 9a4 4 0 0 1 8 0',
  dumbbell: 'M6 6h3v12H6z M15 6h3v12h-3z M3 9v6m18-6v6 M3 12h3m3 0h6m3 0h3',
  wrench: 'M20.3 7.2a5.5 5.5 0 0 1-7 7l-6.8 6.1a2.1 2.1 0 0 1-3-3l6.2-6.8a5.5 5.5 0 0 1 7-7l-3.6 3.6 3.5 3.5 3.7-3.4Z',
  local: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  calendar: 'M4 6h16v14H4z M4 10h16 M8 4v4m8-4v4 M8 14h2m4 0h2m-8 3h2',
  team: 'M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM6 19v-2c0-2 2-4 6-4s6 2 6 4v2ZM18 6a3 3 0 0 1 0 6m1 2c2 0 3 2 3 4m-16-6a3 3 0 0 1 0-6m-1 8c-2 0-3 2-3 4',
  document: 'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6m-6 4h6',
  mail: 'M3 6h18v12H3z m1 1 8 6 8-6',
  terminal: 'M4 4h16v16H4z M7 8h10 M8 13h1m3 0h1m3 0h1 M8 16h1m3 0h1m3 0h1',
  tasks: 'M4 7l1 1 2-3m-3 8 1 1 2-3m-3 8 1 1 2-3 M10 7h10m-10 6h10m-10 6h10',
  controls: 'M5 4v5m0 4v7m7-16v9m0 4v3m7-16v2m0 4v10 M3 9h4v4H3z m7 4h4v4h-4z m7-7h4v4h-4z',
  trend: 'M4 4v16h16 M7 15l4-4 3 2 5-6 M15 7h4v4',
  play: 'M4 12h15m-5-5 5 5-5 5 M4 6v12',
}

const productShapes = {
  dot: <>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M8 10q1.6 2 0 4 M11 8q3 4 0 8 M14 6q4.6 6 0 12" />
  </>,
  tap: <>
    <path d="m7 2.5 11 1.3-1.6 13.9L5.5 19z M5.5 19l-3 2h17l2-2.5-5.1-.8" />
    <path d="m9.4 7.8 5.3.5m-5.6 2.8 3.6.3" />
  </>,
  core: <>
    <path d="m10 10-4-4m8 4 4-4m-4 8 4 4m-8-4-4 4" />
    <circle cx="12" cy="12" r="3" />
    <circle cx="4.5" cy="4.5" r="2" />
    <circle cx="19.5" cy="4.5" r="2" />
    <circle cx="4.5" cy="19.5" r="2" />
    <circle cx="19.5" cy="19.5" r="2" />
  </>,
}

export type NavIconName = keyof typeof navItemPaths | keyof typeof productShapes

export function NavItemIcon({ name, className = 'nav-item-icon' }: { name: NavIconName; className?: string }) {
  if (name === 'dot' || name === 'tap' || name === 'core') {
    return <svg className={className} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {productShapes[name]}
    </svg>
  }

  return <svg className={className} width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={navItemPaths[name]} /></svg>
}

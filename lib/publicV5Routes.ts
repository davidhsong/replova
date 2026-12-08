export const publicV5Routes = {
  index: '/',
  dashboard: '/tour',
  tap: '/products/replova-tap',
  dot: '/products/replova-dot',
  signin: '/signin',
  'create-account': '/onboard',
  'verify-email': '/signin/verify',
  'access-review': '/access-review',
  'accept-invite': '/accept-invite',
  'activate-account': '/activate-account',
  'forgot-password': '/signin/forgot-password',
  'reset-email': '/signin/reset-link-sent',
  'reset-password': '/update-password',
  'change-password': '/change-password',
  'password-updated': '/signin/password-saved',
  'expired-link': '/signin/expired',
  account: '/account',
  'book-demo': '/demo',
  'demo-details': '/demo/details',
  'demo-confirmed': '/demo/confirmed',
  'manage-demo': '/demo/manage',
  'demo-cancelled': '/demo/cancelled',
  help: '/help',
  privacy: '/privacy',
  terms: '/terms',
  refunds: '/refunds',
  integrations: '/integrations',
  'customer-retention-research': '/customer-retention-research',
  feedback: '/feedback-preview',
  'feedback-received': '/feedback-preview/received',
  '404': '/404',
} as const

export type PublicV5Page = keyof typeof publicV5Routes
export const demoBookingPages = ['book-demo', 'demo-details', 'demo-confirmed', 'manage-demo', 'demo-cancelled'] as const
export const informationPages = ['help', 'privacy', 'terms', 'refunds', 'integrations', 'customer-retention-research'] as const
export const approvedMarketingPages: readonly PublicV5Page[] = ['index', 'dashboard', 'tap', 'dot', ...informationPages, 'feedback', 'feedback-received', ...demoBookingPages]
export const indexedV5Pages = new Set<PublicV5Page>(['index', 'dashboard', 'tap', 'dot', ...informationPages, 'book-demo'])

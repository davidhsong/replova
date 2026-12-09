import type { NextConfig } from "next";
import { approvedMarketingPages, publicV5Routes, type PublicV5Page } from './lib/publicV5Routes';

// The interactive workspace owns only the views it implements. Keep existing
// feature pages and role-specific entry points on their original handlers.
const approvedWorkspaceViews = [
  '', '/assistant', '/feedback', '/issues', '/issues/:id', '/themes',
  '/playbooks', '/playbooks/:id([0-9a-fA-F-]{36})', '/tap', '/dot', '/devices',
  '/connections', '/integrations', '/savings', '/settings', '/settings/business',
  '/settings/team', '/settings/automation', '/settings/preferences', '/settings/privacy',
  '/settings/billing', '/settings/hardware', '/team', '/billing',
]

const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: {
    // Includes the shared navigation, booking, and public directory templates.
    '/approved-site/**': ['./public-v5/approved/*.html'],
    '/workspace-ui/**': ['./workspace-ui/**/*'],
    '/handoff-v5/**': ['./public-v5/*.html', './public-v5/approved/navigation.html'],
    '/signin/**': ['./public-v5/approved/navigation.html'],
    '/onboard/**': ['./public-v5/approved/navigation.html'],
    '/update-password': ['./public-v5/approved/navigation.html'],
    '/careers/**': ['./public-v5/approved/navigation.html'],
    '/resources/**': ['./public-v5/approved/navigation.html'],
    '/t/**': ['./public-v5/feedback*.html'],
  },
  async headers() {
    const sensitive = [
      { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
    ]
    return [
      { source: '/:path*', headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
      ] },
      ...['/dashboard/:path*', '/auth/:path*', '/api/auth/:path*', '/device-setup/:path*', '/signin/:path*']
        .map(source => ({ source, headers: sensitive })),
    ]
  },
  async rewrites() {
    return {
      beforeFiles: [
        ...approvedWorkspaceViews.map(view => ({
          source: '/dashboard' + view,
          destination: '/workspace-ui' + view.replace('([0-9a-fA-F-]{36})', ''),
        })),
        { source:'/business-access-admin', destination:'/handoff-v5/business-access-admin' },
        ...Object.entries(publicV5Routes).map(([page, source]) => ({
          source,
          destination: (approvedMarketingPages.includes(page as PublicV5Page) ? '/approved-site/' : '/handoff-v5/') + page,
          ...(page === 'create-account'
            ? { missing: [{ type: 'query' as const, key: 'add', value: 'true' }] }
            : {}),
        })),
      ],
      afterFiles: [{ source:'/:device/t/:placard([0-9a-fA-F-]{36})', destination:'/t/:placard' }],
      fallback: [{ source: '/:path*', destination: '/handoff-v5/404' }],
    }
  },
  async redirects() {
    return [
      { source: '/products/replova-ai', destination: '/tour' },
      { source: '/products/replova-core', destination: '/tour' },
      { source: '/dashboard-preview/:path*', destination: '/tour' },
      { source: '/contact', destination: '/help' },
      { source: '/platform/how-it-works', destination: '/tour' },
      { source: '/platform/replova-tap', destination: '/products/replova-tap' },
      { source: '/platform/how-tap-works', destination: '/products/replova-tap#how-it-works' },
      ...Object.entries(publicV5Routes).filter(([page]) => page !== 'dashboard' && page !== '404')
        .map(([page, destination]) => ({ source: '/' + page + '.html', destination })),
      ...Object.entries(publicV5Routes).map(([page, destination]) => ({ source: '/handoff-v5/' + page, destination })),
      { source: '/dashboard.html', destination: '/tour' },
      { source: '/industries/automotive', destination: '/industries/auto-repair-quick-lube' },
    ].map(rule => ({ ...rule, permanent: true }))
      .concat({source:'/dashboard/youtube/:path*',destination:'/dashboard/connections',permanent:false})
  },
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;

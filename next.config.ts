import type { NextConfig } from "next";
import { publicV5Routes } from './lib/publicV5Routes';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: {
    '/workspace-ui/**': ['./workspace-ui/**/*'],
    '/handoff-v5/**': ['./public-v5/*.html'],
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
        { source:'/dashboard/:path*', destination:'/workspace-ui/:path*' },
        { source:'/business-access-admin', destination:'/handoff-v5/business-access-admin' },
        ...Object.entries(publicV5Routes).map(([page, source]) => ({
          source,
          destination: '/handoff-v5/' + page,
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
      { source: '/platform/how-tap-works', destination: '/products/replova-tap' },
      ...Object.entries(publicV5Routes).filter(([page]) => page !== 'dashboard' && page !== '404')
        .map(([page, destination]) => ({ source: '/' + page + '.html', destination })),
      ...Object.entries(publicV5Routes).map(([page, destination]) => ({ source: '/handoff-v5/' + page, destination })),
      { source: '/dashboard.html', destination: '/tour' },
      { source: '/industries/automotive', destination: '/industries/auto-repair-quick-lube' },
    ].map(rule => ({ ...rule, permanent: true }))
  },
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;

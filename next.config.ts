import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: { '/workspace-ui/**': ['./workspace-ui/**/*'] },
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
      beforeFiles: [{ source:'/dashboard/:path*', destination:'/workspace-ui/:path*' }],
      afterFiles: [{ source:'/:device/t/:placard([0-9a-fA-F-]{36})', destination:'/t/:placard' }],
      fallback: [],
    }
  },
  async redirects() {
    return [
      { source: '/products/replova-ai', destination: '/products/replova-core' },
      { source: '/platform/replova-tap', destination: '/products/replova-tap' },
      { source: '/platform/how-tap-works', destination: '/products/replova-tap#how-it-works' },
      { source: '/industries/automotive', destination: '/industries/auto-repair-quick-lube' },
    ].map(rule => ({ ...rule, permanent: true }))
  },
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;

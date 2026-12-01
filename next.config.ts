import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source:'/:device/t/:placard([0-9a-fA-F-]{36})', destination:'/t/:placard' }]
  },
  async redirects() {
    return [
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

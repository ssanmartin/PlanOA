import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['@resvg/resvg-js'],
  outputFileTracingIncludes: {
    '/api/**': ['./data/**/*'],
  },
};

export default nextConfig;

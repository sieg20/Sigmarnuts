import type { NextConfig } from 'next';

const config: NextConfig = {
  // Workspace packages export TypeScript source (see docs/DECISIONS.md).
  transpilePackages: ['@aos/aos-data', '@aos/bsdata', '@aos/roster'],
  reactStrictMode: true,
};

export default config;

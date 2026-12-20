import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@qlcv/shared'],
  reactStrictMode: true,
};

export default nextConfig;

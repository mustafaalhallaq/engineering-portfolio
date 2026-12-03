import { existsSync } from 'node:fs';
/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  // Set BASE_PATH when hosting under a sub-path, e.g. GitHub Pages project sites.
  basePath: process.env.BASE_PATH || '',
  reactStrictMode: true,
  // no framework badge, even in local development screenshots
  devIndicators: false,
  env: {
    NEXT_PUBLIC_BASE_PATH: process.env.BASE_PATH || '',
    // Always defined so the public build inlines '0' and drops private-preview code entirely.
    NEXT_PUBLIC_PRIVATE_PREVIEW: process.env.NEXT_PUBLIC_PRIVATE_PREVIEW === '1' ? '1' : '0',
    // The July 2026 wing revision appears only when its GLB is present (it is not committed until approved).
    NEXT_PUBLIC_JULY_WING: existsSync('public/models/july-wing-2026.glb') ? '1' : '0',
  },
};
export default nextConfig;

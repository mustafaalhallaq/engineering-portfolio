/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  // Set BASE_PATH when hosting under a sub-path, e.g. GitHub Pages project sites.
  basePath: process.env.BASE_PATH || '',
  reactStrictMode: true,
};
export default nextConfig;

import type { MetadataRoute } from 'next';
import { IS_PUBLIC, METADATA_BASE } from '@/lib/site-url';
export const dynamic = 'force-static';
export default function robots(): MetadataRoute.Robots {
  // Until a real address is set, the build is a private preview and asks crawlers to stay out.
  if (!IS_PUBLIC) return { rules: [{ userAgent: '*', disallow: '/' }] };
  return { rules: [{ userAgent: '*', allow: '/' }], sitemap: `${METADATA_BASE.href}sitemap.xml` };
}

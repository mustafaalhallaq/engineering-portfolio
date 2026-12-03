import type { MetadataRoute } from 'next';
import { getExperiencePages, getProjects } from '@/lib/content';
import { METADATA_BASE } from '@/lib/site-url';
export const dynamic = 'force-static';
export default function sitemap(): MetadataRoute.Sitemap {
  const base = METADATA_BASE.href.replace(/\/$/, '');
  const pages = ['/', '/projects/', '/experience/', '/certificates/', '/about/', '/cv/', '/recruiter/'];
  const roles = getExperiencePages().map((e) => (e.slug === 'khutwa' ? '/khutwa/' : `/experience/${e.slug}/`));
  return [...pages, ...getProjects().map((p) => `/projects/${p.slug}/`), ...roles].map((u) => ({ url: base + u }));
}

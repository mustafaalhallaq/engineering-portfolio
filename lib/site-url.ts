import { site } from './content';

/**
 * The public address of the site, from SITE_URL or content/site.json (siteUrl).
 * Set it once, in one of those two places, when the domain is chosen. Until then the build
 * is treated as a private preview: pages are marked noindex and robots.txt blocks crawlers.
 */
export const SITE_URL = (process.env.SITE_URL || site.siteUrl || '').replace(/\/$/, '');
export const IS_PUBLIC = /^https:\/\//.test(SITE_URL) && !/example\.(com|org)/.test(SITE_URL);
/** Absolute base for metadata. Falls back to localhost so previews still build. */
export const METADATA_BASE = new URL(IS_PUBLIC ? `${SITE_URL}/` : 'http://localhost:3000/');

import manifest from '@/public/media/manifest.json';

const BASE = process.env.BASE_PATH || '';
const m = manifest as Record<string, { w: number; h: number }>;

export function withBase(href: string): string {
  if (!href.startsWith('/')) return href;
  return BASE + href;
}

/** Returns src, srcset and intrinsic size for a figure key such as "rc-car/cad-assembly". */
export function media(key: string) {
  const info = m[key] ?? { w: 1200, h: 800 };
  const src = withBase(`/media/${key}.webp`);
  const srcSet = info.w > 900 ? `${withBase(`/media/${key}-800.webp`)} 800w, ${src} ${info.w}w` : undefined;
  return { src, srcSet, width: info.w, height: info.h };
}

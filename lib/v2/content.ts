import type { EnvironmentContent } from '@/lib/types';
import { media } from '@/lib/media';

/** Resolves the still images an environment refers to, at build time. */
export function envFigures(env: EnvironmentContent, alt?: string) {
  const stationFigures: Record<string, { src: string; width: number; height: number }> = {};
  Object.values(env.stations ?? {}).forEach((s) => {
    if (s.figure) { const m = media(s.figure); stationFigures[s.figure] = { src: m.srcSet ? m.src.replace('.webp', '-800.webp') : m.src, width: m.width, height: m.height }; }
  });
  const fb = env.fallback ? media(env.fallback) : null;
  return {
    stationFigures,
    fallback: fb ? { src: fb.src, width: fb.width, height: fb.height, alt: env.fallbackAlt ?? alt ?? '' } : undefined,
  };
}

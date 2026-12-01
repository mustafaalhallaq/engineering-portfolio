/** Rendering-quality preference, kept apart from the renderer so pages can read it without loading three.js. */

export type Quality = 'ultra' | 'high' | 'medium' | 'low';
const QKEY = 'gfx-quality';
/** A visitor's manual choice, if any ('auto' or missing means automatic). */
export function storedQuality(): Quality | null {
  try { const v = localStorage.getItem(QKEY); return v === 'ultra' || v === 'high' || v === 'medium' || v === 'low' ? v : null; } catch { return null; }
}
export function storeQuality(q: Quality | 'auto') { try { if (q === 'auto') localStorage.removeItem(QKEY); else localStorage.setItem(QKEY, q); } catch { /* private mode */ } window.dispatchEvent(new CustomEvent('gfx-quality')); }

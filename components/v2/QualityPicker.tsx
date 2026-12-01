'use client';
import { useEffect, useState } from 'react';
import { storedQuality, storeQuality, type Quality } from '@/lib/v2/quality';

const TIERS: { id: Quality | 'auto'; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'ultra', label: 'Ultra' },
];

/** Rendering quality: automatic by default, or pinned by the visitor (kept in this browser only). */
export default function QualityPicker({ current }: { current?: () => Quality | undefined }) {
  const [choice, setChoice] = useState<Quality | 'auto'>('auto');
  const [live, setLive] = useState<Quality | undefined>();
  useEffect(() => {
    setChoice(storedQuality() ?? 'auto');
    const t = window.setInterval(() => setLive(current?.()), 1000);
    setLive(current?.());
    return () => window.clearInterval(t);
  }, [current]);
  return (
    <label className="env-quality">
      <span className="mono">Rendering quality</span>
      <select value={choice} onChange={(e) => { const q = e.target.value as Quality | 'auto'; setChoice(q); storeQuality(q); }}>
        {TIERS.map((t) => <option key={t.id} value={t.id}>{t.id === 'auto' && live ? `Auto (${live})` : t.label}</option>)}
      </select>
    </label>
  );
}

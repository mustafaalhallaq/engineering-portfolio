'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import data from '@/content/timeline.json';

type Item = { id: string; lane: string; title: string; when: string; from: string; to: string; state: 'done' | 'ongoing' | 'expected'; text: string; href?: string; certificate?: string; certificateLabel?: string; basis?: string };
const T = data as { axis: { from: string; to: string }; lanes: Record<string, string>; items: Item[] };
const STATE = { done: 'Completed', ongoing: 'Ongoing', expected: 'Expected' };
const m = (s: string) => { const [y, mo] = s.split('-').map(Number); return y * 12 + (mo - 1); };

/**
 * The professional timeline as a drawing-sheet chart: one lane per kind of work, a bar for
 * each documented period, a mark for each dated certificate. The same items follow as an
 * ordinary list, so the timeline reads without the chart (and is what screen readers get).
 */
export default function CareerTimeline({ compact = false }: { compact?: boolean }) {
  const [lane, setLane] = useState<string>('all');
  const [hot, setHot] = useState<string>('');
  const a0 = m(T.axis.from), a1 = m(T.axis.to) + 1, span = a1 - a0;
  const pos = (it: Item) => ({ left: `${((m(it.from) - a0) / span) * 100}%`, width: `${Math.max(1.2, ((m(it.to) + 1 - m(it.from)) / span) * 100)}%` });
  const lanes = Object.entries(T.lanes).filter(([k]) => T.items.some((i) => i.lane === k));
  const items = useMemo(() => T.items.filter((i) => lane === 'all' || i.lane === lane), [lane]);
  const years: number[] = []; for (let y = Math.ceil(a0 / 12); y * 12 < a1; y++) years.push(y);
  const now = new Date(); const nowM = now.getFullYear() * 12 + now.getMonth();
  // overlapping periods in one lane stack on separate rows
  const rows = (k: string) => {
    const row: Record<string, number> = {}; const ends: number[] = [];
    T.items.filter((i) => i.lane === k).sort((x, y) => m(x.from) - m(y.from)).forEach((it) => {
      let r = ends.findIndex((e) => e < m(it.from)); if (r < 0) { r = ends.length; ends.push(0); }
      ends[r] = m(it.to) + (it.from === it.to ? 0 : 0); row[it.id] = r;
    });
    return { row, n: Math.max(1, ends.length) };
  };
  const link = (it: Item) => it.certificate ? `/certificates/#${it.certificate}` : it.href;
  return (
    <div className="tl">
      <div className="tl-filter" role="group" aria-label="Show">
        {[['all', 'Everything'], ...lanes].map(([k, v]) => <button key={k} type="button" aria-pressed={lane === k} onClick={() => setLane(k)}>{v}</button>)}
      </div>
      {!compact && (
        <div className="tl-chart" aria-hidden="true">
          <div className="tl-axis">
            {years.map((y) => <span key={y} className="tl-year" style={{ left: `${((y * 12 - a0) / span) * 100}%` }}>{y}</span>)}
            {nowM >= a0 && nowM < a1 && <div className="tl-now" style={{ left: `${((nowM - a0 + 0.5) / span) * 100}%` }}><span>Now</span></div>}
          </div>
          {lanes.map(([k, v]) => (
            <div key={k} className="tl-lane" data-dim={lane !== 'all' && lane !== k || undefined}>
              <span className="tl-lane-name mono">{v}</span>
              <div className="tl-track" style={{ height: `${18 + 26 * rows(k).n}px` }}>
                {T.items.filter((i) => i.lane === k).map((it) => (
                  <a key={it.id} href={`#tl-${it.id}`} tabIndex={-1} className="tl-bar" data-state={it.state} data-point={it.from === it.to || undefined} data-hot={hot === it.id || undefined}
                    style={{ ...pos(it), top: `${9 + 26 * (rows(k).row[it.id] ?? 0) + (it.from === it.to ? 5 : 0)}px` }} onMouseEnter={() => setHot(it.id)} onMouseLeave={() => setHot('')} title={`${it.title}, ${it.when}`}><span>{it.title}</span></a>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <ol className="tl-list">
        {items.map((it) => (
          <li key={it.id} id={`tl-${it.id}`} data-state={it.state} data-hot={hot === it.id || undefined} onMouseEnter={() => setHot(it.id)} onMouseLeave={() => setHot('')}>
            <span className="mono tl-when">{it.when}</span>
            <span className="tl-state mono">{STATE[it.state]}</span>
            <span className="tl-title">{link(it) ? <Link href={link(it)!}>{it.title}</Link> : it.title}</span>
            <span className="tl-text">{it.text}{it.certificate && <> <Link href={`/certificates/#${it.certificate}`} className="mono tl-pdf">{it.certificateLabel ?? 'Original PDF'}</Link></>}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

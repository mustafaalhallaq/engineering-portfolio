'use client';
/**
 * Environment 07: entrepreneurship and technology. An interactive map of who the
 * platform is designed to connect, my CFO workstreams and the venture timeline.
 * No logo, screenshots, figures or internal documents are shown: none are approved
 * for publication yet.
 */
import { useState } from 'react';

const NODES = [
  { id: 'students', label: 'Students', x: 18, y: 26 },
  { id: 'graduates', label: 'Graduates', x: 18, y: 74 },
  { id: 'universities', label: 'Universities', x: 82, y: 26 },
  { id: 'employers', label: 'Employers', x: 82, y: 74 },
];

const STREAMS = [
  { id: 'plan', title: 'Financial planning', text: 'Planning and forecasting for 2026 to 2029.' },
  { id: 'cost', title: 'Cost modelling', text: 'The platform’s costs, including AI and IT services and the cost of serving each user.' },
  { id: 'price', title: 'Pricing and break-even', text: 'Using the cost model to shape pricing plans and the break-even point.' },
  { id: 'budget', title: 'Budget and tax', text: 'Setting the marketing budget and reviewing the tax position.' },
  { id: 'invest', title: 'Investor materials', text: 'Investor and pitch materials, and the search for funding and grants.' },
];

const TIMELINE = [
  { when: '2026', what: 'Co-founded Khutwa; Chief Financial Officer.' },
  { when: 'April 2026', what: 'QRCE entrepreneurship programme session on finance for start-ups.' },
  { when: 'Now', what: 'Early development. Product screens will be shown once the founders approve them.' },
];

export default function KhutwaEnvironment() {
  const [node, setNode] = useState<string | null>(null);
  const [stream, setStream] = useState(STREAMS[0].id);
  const s = STREAMS.find((x) => x.id === stream)!;
  return (
    <section className="khutwa-env" aria-labelledby="k-title">
      <div className="wrap grid gap-10 py-14 sm:py-20 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="mono m-0 text-muted">Environment 07 · Entrepreneurship and technology</p>
          <h1 id="k-title" className="env-title">Khutwa</h1>
          <p className="mt-4 max-w-[44ch] text-ink-2">A career-development start-up. The platform is designed to connect students, graduates, universities and employers in one place. I am a co-founder and the Chief Financial Officer.</p>
          <ul className="env-basis" aria-label="What this view is">
            <li data-kind="illustrative"><span className="mono">Illustrative</span> A diagram of the platform’s intended audiences. It is not a product screen.</li>
          </ul>
          <div className="mt-8">
            <p className="mono m-0 text-muted">My workstreams as CFO</p>
            <div className="k-streams mt-3" role="tablist" aria-label="CFO workstreams">
              {STREAMS.map((x, i) => (
                <button key={x.id} role="tab" type="button" aria-selected={stream === x.id} onClick={() => setStream(x.id)}><span className="mono">{String(i + 1).padStart(2, '0')}</span> {x.title}</button>
              ))}
            </div>
            <p className="k-stream-text" role="tabpanel">{s.text}</p>
            <p className="mono mt-3 text-muted">Financial models, ownership and internal documents are confidential and are not published.</p>
          </div>
        </div>
        <div className="lg:col-span-7">
          <svg className="k-map" viewBox="0 0 100 100" role="group" aria-label="Diagram: the platform at the centre, connected to students, graduates, universities and employers.">
            <defs><pattern id="kgrid" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M5 0H0V5" fill="none" stroke="currentColor" strokeOpacity=".08" strokeWidth=".2" /></pattern></defs>
            <rect width="100" height="100" fill="url(#kgrid)" />
            {NODES.map((n) => (
              <g key={n.id} className={`k-link ${node && node !== n.id ? 'dim' : ''}`}>
                <line x1="50" y1="50" x2={n.x} y2={n.y} />
                <line className="k-flow" x1={n.x} y1={n.y} x2="50" y2="50" />
              </g>
            ))}
            <g className="k-core">
              <rect x="38" y="44" width="24" height="12" />
              <text x="50" y="51.6" textAnchor="middle">Khutwa</text>
            </g>
            {NODES.map((n) => (
              <g key={n.id} className={`k-node ${node === n.id ? 'on' : ''}`} tabIndex={0} role="button" aria-pressed={node === n.id}
                onClick={() => setNode((v) => (v === n.id ? null : n.id))} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setNode((v) => (v === n.id ? null : n.id)); } }}
                onMouseEnter={() => setNode(n.id)} onMouseLeave={() => setNode(null)} data-cursor-label={n.label}>
                <circle cx={n.x} cy={n.y} r="7.5" />
                <text x={n.x} y={n.y + 12.5} textAnchor="middle">{n.label}</text>
              </g>
            ))}
          </svg>
          <ol className="k-timeline">
            {TIMELINE.map((t) => <li key={t.when}><span className="mono">{t.when}</span><p>{t.what}</p></li>)}
          </ol>
        </div>
      </div>
    </section>
  );
}

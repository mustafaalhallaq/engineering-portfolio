'use client';
/**
 * Conceptual drawing of the Khutwa platform ecosystem: the four audiences it is designed
 * to connect, drawn as a drawing-office sheet. It is an illustration of the stated aim,
 * not a product screen; no logo, interface, numbers or internal material appear.
 */
import { useState } from 'react';

type Node = { id: string; label: string; x: number; y: number; glyph: string };

// Simple line glyphs, drawn in the sheet's ink: cap, scroll, columns, briefcase.
const NODES: Node[] = [
  { id: 'students', label: 'Students', x: 20, y: 24, glyph: 'M-4 0 L0 -2.2 L4 0 L0 2.2 Z M-2.6 0.9 V3 Q0 4.4 2.6 3 V0.9 M4 0 V3' },
  { id: 'graduates', label: 'Graduates', x: 20, y: 76, glyph: 'M-4 -2.4 H4 V2.4 H-4 Z M-4 -2.4 Q-5.4 -2.4 -5.4 -1.2 Q-5.4 0 -4 0 M4 2.4 Q5.4 2.4 5.4 1.2 Q5.4 0 4 0 M-1 2.4 V4.6 L0 3.8 L1 4.6 V2.4' },
  { id: 'universities', label: 'Universities', x: 80, y: 24, glyph: 'M-4.6 -1.2 L0 -4 L4.6 -1.2 Z M-3.6 -0.6 V3 M-1.2 -0.6 V3 M1.2 -0.6 V3 M3.6 -0.6 V3 M-4.8 3.6 H4.8' },
  { id: 'employers', label: 'Employers', x: 80, y: 76, glyph: 'M-4.4 -1.4 H4.4 V3.6 H-4.4 Z M-1.6 -1.4 V-3 H1.6 V-1.4 M-4.4 0.8 H4.4' },
];

/** Orthogonal route from a node to the core, like a services drawing. */
const route = (n: Node) => {
  const cx = n.x < 50 ? 41 : 59, cy = n.y < 50 ? 46 : 54;
  const mx = n.x < 50 ? n.x + 10 : n.x - 10;
  return `M${n.x + (n.x < 50 ? 6 : -6)} ${n.y} H${mx} V${cy} H${cx}`;
};

export default function KhutwaMap({ compact = false }: { compact?: boolean }) {
  const [node, setNode] = useState<string | null>(null);
  return (
    <figure className={`k-sheet ${compact ? 'k-compact' : ''}`}>
      <svg className="k-map" viewBox="0 0 100 100" role="group" aria-label="Conceptual diagram: the Khutwa platform at the centre, connected to students, graduates, universities and employers.">
        <defs>
          <pattern id="kgrid" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M5 0H0V5" fill="none" stroke="currentColor" strokeOpacity=".07" strokeWidth=".2" /></pattern>
          <pattern id="khatch" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="1.6" stroke="currentColor" strokeOpacity=".22" strokeWidth=".3" /></pattern>
        </defs>
        <rect width="100" height="100" fill="url(#kgrid)" />
        <rect className="k-border" x="2" y="2" width="96" height="96" />
        {/* V5, Khutwa page only (the home page shows the compact sheet unchanged): an inner frame and zone ticks, both stopping at the title block */}
        {!compact && <path className="k-border" d="M56 96H4V4H96V88" fill="none" style={{ strokeWidth: 0.15 }} />}
        {!compact && <g className="k-border" style={{ strokeWidth: 0.15 }}>
          {[1, 2, 3].map((i) => {
            const t = 2 + (96 * i) / 4;
            return <g key={i}><line x1={t} y1="2" x2={t} y2="4" />{t < 56 && <line x1={t} y1="96" x2={t} y2="98" />}<line x1="2" y1={t} x2="4" y2={t} /><line x1="96" y1={t} x2="98" y2={t} /></g>;
          })}
        </g>}
        {/* construction: the two axes the audiences sit on */}
        <g className="k-con"><line x1="50" y1="6" x2="50" y2="94" /><line x1="6" y1="50" x2="94" y2="50" /><circle cx="50" cy="50" r="17" /></g>
        {NODES.map((n) => (
          <g key={n.id} className={`k-link ${node && node !== n.id ? 'dim' : ''}`}>
            <path d={route(n)} />
            <path className="k-flow" d={route(n)} />
          </g>
        ))}
        {/* connection dots where each route enters the core */}
        {!compact && NODES.map((n) => <circle key={`j-${n.id}`} cx={n.x < 50 ? 38 : 62} cy={n.y < 50 ? 46 : 54} r="0.65" fill="currentColor" opacity={node && node !== n.id ? 0.2 : 0.8} />)}
        <g className="k-core">
          <rect x="38" y="43" width="24" height="14" fill="url(#khatch)" />
          <rect x="38" y="43" width="24" height="14" className="k-core-box" />
          <text x="50" y="50.4" textAnchor="middle">Khutwa</text>
          <text x="50" y="54.4" textAnchor="middle" className="k-core-sub">one platform</text>
        </g>
        {NODES.map((n) => (
          <g key={n.id} className={`k-node ${node === n.id ? 'on' : ''}`} tabIndex={0} role="button" aria-pressed={node === n.id} aria-label={n.label}
            onClick={() => setNode((v) => (v === n.id ? null : n.id))} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setNode((v) => (v === n.id ? null : n.id)); } }}
            onMouseEnter={() => setNode(n.id)} onMouseLeave={() => setNode(null)}>
            <circle cx={n.x} cy={n.y} r="7" />
            <path d={n.glyph} transform={`translate(${n.x} ${n.y})`} className="k-glyph" />
            <text x={n.x} y={n.y + 11.6} textAnchor="middle">{n.label}</text>
          </g>
        ))}
        {/* title block */}
        <g className="k-title">
          <rect x="56" y="88" width="42" height="10" />
          <line x1="56" y1="93" x2="98" y2="93" />
          <text x="57.4" y="91.6">Khutwa · platform ecosystem</text>
          <text x="57.4" y="96.6">Conceptual, not a product screen</text>
        </g>
      </svg>
      {!compact && <figcaption className="mono">Illustrative. Drawn from the stated aim of the platform; no logo, interface or internal material is shown.</figcaption>}
    </figure>
  );
}

/**
 * A concept diagram of how the CFO workstreams fit together: costs, pricing, break-even,
 * budget and funding over the 2026 to 2029 planning horizon. It has no numbers on it on
 * purpose. Khutwa's real figures are confidential, so the axes carry no scale and the
 * lines are generic shapes, not the venture's model.
 */
const W = 520, H = 300, L = 48, R = 16, T = 22, B = 44;
const x = (u: number) => L + u * (W - L - R);
const y = (v: number) => H - B - v * (H - T - B);

export default function KhutwaMethod({ active }: { active: string }) {
  const on = (...ids: string[]) => (ids.includes(active) ? 'k-m-on' : 'k-m-off');
  // generic shapes: fixed cost floor, cost rising with users, revenue rising faster, crossing once
  const fixed = 0.32, varSlope = 0.28, revSlope = 0.72;
  const be = fixed / (revSlope - varSlope);
  const cost = `M${x(0)},${y(fixed)} L${x(1)},${y(fixed + varSlope)}`;
  const rev = `M${x(0)},${y(0)} L${x(1)},${y(revSlope)}`;
  const gap = `M${x(0)},${y(0)} L${x(be)},${y(revSlope * be)} L${x(0)},${y(fixed)} Z`;
  const years = ['2026', '2027', '2028', '2029'];
  return (
    <figure className="k-method" aria-labelledby="k-method-cap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Concept diagram: fixed and per-user costs, revenue from pricing, the break-even point where they cross, the marketing budget and the funding gap before break-even, across the 2026 to 2029 plan. No figures are shown.">
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} className="k-m-axis" />
        <line x1={L} y1={T} x2={L} y2={H - B} className="k-m-axis" />
        <g className={on('plan')}>
          {years.map((yr, i) => <g key={yr}><line x1={x(i / 3)} x2={x(i / 3)} y1={H - B} y2={H - B + 5} className="k-m-axis" /><text x={x(i / 3)} y={H - B + 18} textAnchor="middle">{yr}</text></g>)}
          <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" className="k-m-lab">Planning horizon, users growing over time</text>
        </g>
        <path d={gap} className={`k-m-gap ${on('invest')}`} />
        <text x={x(be * 0.3)} y={y(fixed * 0.55)} className={`k-m-note ${on('invest')}`}>funding gap</text>
        <path d={cost} className={`k-m-cost ${on('cost', 'price')}`} />
        <text x={x(0.98)} y={y(fixed + varSlope) - 8} textAnchor="end" className={`k-m-note ${on('cost')}`}>total cost: fixed + cost per user</text>
        <path d={rev} className={`k-m-rev ${on('price')}`} />
        <text x={x(0.98)} y={y(revSlope) - 8} textAnchor="end" className={`k-m-note ${on('price')}`}>revenue from the pricing plans</text>
        <g className={on('price', 'plan')}>
          <circle cx={x(be)} cy={y(revSlope * be)} r={5} className="k-m-be" />
          <text x={x(be) + 10} y={y(revSlope * be) + 18} className="k-m-note">break-even</text>
        </g>
        <g className={on('budget')}>
          {[0.08, 0.42, 0.75].map((u, i) => <rect key={u} x={x(u)} y={y(0.1 + i * 0.03)} width={22} height={y(0) - y(0.1 + i * 0.03)} className="k-m-bar" />)}
          <text x={x(0.75) - 6} y={y(0.16) - 8} textAnchor="end" className="k-m-note">marketing budget</text>
        </g>
        <text x={14} y={(T + H - B) / 2} textAnchor="middle" transform={`rotate(-90 14 ${(T + H - B) / 2})`} className="k-m-lab">Money, no scale</text>
      </svg>
      <figcaption id="k-method-cap" className="mono k-src">Concept diagram of how the workstreams connect. It carries no Khutwa figures: the shapes are generic and there is no scale.</figcaption>
    </figure>
  );
}

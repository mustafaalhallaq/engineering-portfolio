/**
 * The first thing on screen, before any script runs: a drawing-sheet section of the
 * wing's NACA 4412 root aerofoil with its published chord. It is plain SVG in the page,
 * drawn in by CSS, and hands over to the 3D wing once that is ready.
 */
function naca4412(n = 60) {
  const m = 0.04, p = 0.4, t = 0.12;
  const up: [number, number][] = [], lo: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const x = (1 - Math.cos((i / n) * Math.PI)) / 2;
    const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
    const yc = x < p ? (m / (p * p)) * (2 * p * x - x * x) : (m / ((1 - p) ** 2)) * (1 - 2 * p + 2 * p * x - x * x);
    const dy = x < p ? (2 * m / (p * p)) * (p - x) : (2 * m / ((1 - p) ** 2)) * (p - x);
    const th = Math.atan(dy);
    up.push([x - yt * Math.sin(th), yc + yt * Math.cos(th)]);
    lo.push([x + yt * Math.sin(th), yc - yt * Math.cos(th)]);
  }
  return { up, lo, camber: up.map((_, i) => { const x = (1 - Math.cos((i / n) * Math.PI)) / 2; return [x, x < p ? (m / (p * p)) * (2 * p * x - x * x) : (m / ((1 - p) ** 2)) * (1 - 2 * p + 2 * p * x - x * x)] as [number, number]; }) };
}

const W = 1000, X0 = 80, C = 840, Y0 = 210;
const pt = ([x, y]: [number, number]) => `${(X0 + x * C).toFixed(1)},${(Y0 - y * C).toFixed(1)}`;

export default function HeroDrawing() {
  const { up, lo, camber } = naca4412();
  const outline = `M${[...up].reverse().map(pt).join(' L')} L${lo.slice(1).map(pt).join(' L')}`;
  const mean = `M${camber.map(pt).join(' L')}`;
  const xs = [0.25, 0.4, 0.6, 0.8];
  return (
    <svg className="hero-drawing" viewBox={`0 0 ${W} 400`} aria-hidden="true" focusable="false">
      <g className="hd-con">
        <line x1={X0 - 50} y1={Y0} x2={X0 + C + 50} y2={Y0} />
        {xs.map((x) => <line key={x} x1={X0 + x * C} y1={Y0 - 150} x2={X0 + x * C} y2={Y0 + 70} />)}
        <circle cx={X0 + 0.25 * C} cy={Y0} r="7" />
      </g>
      <path className="hd-hatch" d={outline} />
      <path className="hd-out" d={outline} pathLength={1} />
      <path className="hd-mean" d={mean} pathLength={1} />
      <g className="hd-dim">
        <line x1={X0} y1={Y0 + 40} x2={X0} y2={Y0 + 128} />
        <line x1={X0 + C} y1={Y0 + 10} x2={X0 + C} y2={Y0 + 128} />
        <line x1={X0} y1={Y0 + 112} x2={X0 + C} y2={Y0 + 112} />
        <line x1={X0 - 8} y1={Y0 + 120} x2={X0 + 8} y2={Y0 + 104} />
        <line x1={X0 + C - 8} y1={Y0 + 120} x2={X0 + C + 8} y2={Y0 + 104} />
        <text x={X0 + C / 2} y={Y0 + 102} textAnchor="middle">Root chord 445.40 mm</text>
        <text x={X0 - 50} y={Y0 - 16}>NACA 4412 root section</text>
        <text x={X0 + 0.25 * C + 14} y={Y0 + 24}>¼ c</text>
      </g>
    </svg>
  );
}

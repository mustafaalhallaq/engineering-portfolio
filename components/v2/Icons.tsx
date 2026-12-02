/** Line icons drawn on a 16 px grid, 1.25 px strokes, to match the ink drawings. */
const PATHS: Record<string, string> = {
  reset: 'M3.2 8a4.8 4.8 0 1 0 1.5-3.5M3 2.6v2.6h2.6',
  expand: 'M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10',
  shrink: 'M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5',
  sliders: 'M2.5 4.5h6M11.5 4.5h2M2.5 11.5h2M7.5 11.5h6M10 3v3M6 10v3',
  close: 'M3.5 3.5l9 9M12.5 3.5l-9 9',
  drawing: 'M8 1.8l5.4 3.1v6.2L8 14.2l-5.4-3.1V4.9zM8 8l5.4-3.1M8 8v6.2M8 8L2.6 4.9',
  play: 'M5 3.2v9.6L12.6 8z',
  pause: 'M5 3v10M11 3v10',
  explode: 'M8 6V1.8M8 10v4.2M6 8H1.8M10 8h4.2M6.3 6.3L3.4 3.4M9.7 9.7l2.9 2.9',
  arrow: 'M2.5 8h11M9.5 4l4 4-4 4',
};

export function Icon({ name, size = 16 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false" className="icon">
      <path d={PATHS[name] ?? ''} fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="square" strokeLinejoin="miter" />
    </svg>
  );
}

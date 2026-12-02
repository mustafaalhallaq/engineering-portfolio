import Link from 'next/link';
import { getExperiencePages, getProjects } from '@/lib/content';

/**
 * The seven environments as one connected sequence: every page ends with the whole route,
 * the current stop marked, and the next stop one click away. The links run through the
 * sheet transition, so moving between disciplines feels like turning drawing sheets.
 */
export function tourStops() {
  const projects = getProjects().filter((p) => p.environment).map((p) => ({ path: `/projects/${p.slug}/`, title: p.shortTitle, kind: (p.environment!.kicker ?? '').split(' · ')[1] ?? p.categories[0] ?? '' }));
  const roles = getExperiencePages();
  const bim = roles.find((r) => r.slug === 'epsilon');
  const khutwa = roles.find((r) => r.slug === 'khutwa');
  return [
    ...projects,
    ...(bim ? [{ path: '/experience/epsilon/', title: 'Building services and BIM', kind: (bim.environment?.kicker ?? '').split(' · ')[1] ?? 'Building engineering' }] : []),
    ...(khutwa ? [{ path: '/khutwa/', title: 'Khutwa', kind: 'Entrepreneurship and technology' }] : []),
  ];
}

export default function EnvTour({ current }: { current: string }) {
  const stops = tourStops();
  const i = stops.findIndex((s) => s.path === current);
  const next = stops[(i + 1) % stops.length];
  return (
    <nav className="env-tour no-print" aria-label="All seven environments">
      <div className="wrap">
        <div className="env-tour-head">
          <p className="mono m-0">The route · {String(i + 1).padStart(2, '0')} of {String(stops.length).padStart(2, '0')}</p>
          {next && <Link href={next.path} className="env-tour-next">Continue to {next.title} <span aria-hidden="true">→</span></Link>}
        </div>
        <ol>
          {stops.map((s, k) => (
            <li key={s.path} aria-current={k === i ? 'step' : undefined}>
              <Link href={s.path}><span className="mono">{String(k + 1).padStart(2, '0')}</span><span className="env-tour-t">{s.title}</span><span className="env-tour-k">{s.kind}</span></Link>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}

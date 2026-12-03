import Link from 'next/link';
import { getExperiencePages, getProjects } from '@/lib/content';

/**
 * The seven environments as one drawing set. Each page ends with its drawing register: a
 * title block that names this sheet, shows the whole set as numbered sheet tabs with the
 * current one inked in, and offers the previous and next sheets. It replaces the separate
 * "continue" link, route grid and previous/next links, so the page ends with one control.
 * The links run through the sheet transition and the environments' ink-in, so moving between
 * disciplines reads as turning to the next drawing.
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

const nn = (k: number) => String(k + 1).padStart(2, '0');

export default function EnvTour({ current }: { current: string }) {
  const stops = tourStops();
  const i = Math.max(0, stops.findIndex((s) => s.path === current));
  const here = stops[i];
  const prev = stops[(i - 1 + stops.length) % stops.length];
  const next = stops[(i + 1) % stops.length];
  const pi = (i - 1 + stops.length) % stops.length, ni = (i + 1) % stops.length;
  return (
    <nav className="reg no-print" aria-label="Drawing register: all seven environments">
      <div className="wrap">
        <div className="reg-block">
          <div className="reg-head">
            <p className="mono reg-k">Drawing register</p>
            <p className="mono reg-sheet">Sheet <b>{nn(i)}</b> of {String(stops.length).padStart(2, '0')}</p>
          </div>
          <ol className="reg-tabs">
            {stops.map((s, k) => (
              <li key={s.path}>
                <Link href={s.path} aria-current={k === i ? 'page' : undefined} aria-label={`${nn(k)} ${s.title}`} title={s.title}>
                  <span className="mono reg-n">{nn(k)}</span>
                  <span className="reg-t">{s.title}</span>
                </Link>
              </li>
            ))}
          </ol>
          <p className="reg-here"><span className="mono">{nn(i)}</span> {here.title}<span className="reg-kind"> · {here.kind}</span></p>
          <div className="reg-pn">
            <Link href={prev.path} rel="prev" className="reg-prev">
              <span className="mono reg-k">← <span className="reg-long">Previous sheet</span><span className="reg-short">Previous</span> · {nn(pi)}</span>
              <span className="reg-pt">{prev.title}</span>
            </Link>
            <Link href={next.path} rel="next" className="reg-next">
              <span className="mono reg-k"><span className="reg-long">Next sheet</span><span className="reg-short">Next</span> · {nn(ni)} →</span>
              <span className="reg-pt">{next.title}</span>
              <span className="reg-kind">{next.kind}</span>
            </Link>
          </div>
        </div>
      </div>
    </nav>
  );
}

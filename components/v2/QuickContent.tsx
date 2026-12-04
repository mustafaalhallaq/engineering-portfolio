import Link from 'next/link';
import { getProjects, profile, site } from '@/lib/content';
import VisitKhutwa from './VisitKhutwa';
import { withBase } from '@/lib/media';
import evidenceJson from '@/content/skills-evidence.json';

type Ev = { kind: string; href?: string; label: string; note: string };
const evidence = evidenceJson as { intro: string; kinds: Record<string, string>; skills: { skill: string; evidence: Ev[] }[]; none: string };

/**
 * Recruiter view. Rendered from the same JSON as every other page, so there is one
 * source of truth: site.json, profile.json and the project files.
 */
export default function QuickContent({ headingLevel = 2 }: { headingLevel?: 1 | 2 }) {
  const projects = getProjects();
  const H = headingLevel === 1 ? 'h1' : 'h2';
  const { experience, education, awards, skills, venture } = profile;
  return (
    <div className="qv-content">
      <H className="m-0 text-[clamp(1.6rem,1.2rem+1.6vw,2.4rem)] font-[580] [font-stretch:110%] tracking-[-0.02em] leading-tight">{site.name}</H>
      <p className="mono mt-2 text-muted">{site.role} · {site.location}</p>
      <p className="mt-4 max-w-[72ch] text-ink-2">{site.intro} {site.statement}</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <a className="btn" href={withBase(site.cv)} download>Download CV (PDF)</a>
        <a className="btn btn-ghost" href={site.linkedin} rel="me noopener" target="_blank">LinkedIn</a>
        <a className="btn btn-ghost" href={`mailto:${site.email}`}>{site.email}</a>
      </div>
      <div className="qv-grid mt-8">
        <section>
          <h3>Education</h3>
          <ul>{education.map((e) => <li key={e.institution}><strong className="font-[560]">{e.award}</strong>, {e.institution}<small>{e.place} · {e.period} · {e.detail}</small></li>)}</ul>
          <h3 className="mt-6">Experience</h3>
          <ul>
            {experience.map((r) => <li key={r.organisation}><strong className="font-[560]">{r.title}</strong>, {r.organisation}<small>{r.period}. {r.summary}</small></li>)}
            <li><strong className="font-[560]">{venture.title}</strong>, {venture.name}<small>{venture.period}. {venture.oneLine}</small><small className="qv-visit"><VisitKhutwa variant="inline" /></small></li>
          </ul>
          <h3 className="mt-6">Awards and certifications</h3>
          <ul>{awards.map((a) => <li key={a.title}>{a.hasDocument ? <Link href={`/certificates/#${a.id}`}>{a.title}</Link> : a.title}<small>{a.issuer}{a.year ? ` · ${a.year}` : ''}{a.hasDocument ? (a.redacted ? ' · redacted PDF' : ' · original PDF') : ''}</small></li>)}</ul>
          <p className="mt-2"><Link href="/certificates/">Certificate archive</Link></p>
        </section>
        <section>
          <h3>Projects</h3>
          <ul>{projects.map((p) => (
            <li key={p.slug}><Link href={`/projects/${p.slug}/`} className="font-[560]">{p.shortTitle}</Link><small>{p.period} · {p.status}. {p.summary}</small></li>
          ))}</ul>
          <h3 className="mt-6">Technical skills</h3>
          <ul>{skills.map((s) => <li key={s.group}><strong className="font-[560]">{s.group}:</strong> {s.items.join(', ')}</li>)}</ul>
        </section>
      </div>
      <section className="qv-evidence mt-10" aria-labelledby="qv-evidence-h">
        <h3 id="qv-evidence-h">Skills and where to see them</h3>
        <p className="mt-2 max-w-[72ch] text-muted">{evidence.intro}</p>
        <table className="qv-ev-table mt-4">
          <thead><tr><th scope="col">Skill</th><th scope="col">Evidence on this site</th></tr></thead>
          <tbody>
            {evidence.skills.map((s) => (
              <tr key={s.skill}>
                <th scope="row">{s.skill}</th>
                <td>
                  {s.evidence.length === 0 ? <span className="text-muted">{evidence.none}</span> : (
                    <ul>
                      {s.evidence.map((e) => (
                        <li key={e.label + e.note}>
                          <span className="mono qv-ev-kind">{evidence.kinds[e.kind] ?? e.kind}</span>{' '}
                          {e.href ? <Link href={e.href}>{e.label}</Link> : <strong className="font-[560]">{e.label}</strong>}: {e.note}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

import Link from 'next/link';
import { getProjects, credentials } from '@/lib/content';
import type { Evidence } from '@/lib/types';

const BASIS: { key: Evidence; text: string }[] = [
  { key: 'measured', text: 'tested on the built part or prototype' },
  { key: 'calculated', text: 'hand calculation or CAD mass properties' },
  { key: 'simulated', text: 'numerical model (CFD or FEA)' },
  { key: 'reported', text: 'taken from the team report or drawing' },
  { key: 'design target', text: 'a requirement, not a result' },
  { key: 'from CAD', text: 'read from the CAD model' },
];

/**
 * Every figure the site quotes, project by project, with its basis, who did the work and
 * what the work does not show. Built from the project files and credentials.json only.
 */
export default function EvidenceCentre() {
  const projects = getProjects();
  const used = new Set(projects.flatMap((p) => (p.keyFacts ?? []).map((f) => f.evidence)));
  return (
    <div className="evc">
      <p className="max-w-[72ch] text-ink-2">Every figure quoted on this site, with where it comes from, who did the work and what the work does not show. The key below explains each basis.</p>
      <ul className="evc-key" aria-label="Basis of each figure">
        {BASIS.filter((b) => used.has(b.key)).map((b) => <li key={b.key}><span className="ev" data-ev={b.key}>{b.key}</span> {b.text}</li>)}
      </ul>
      <div className="evc-list">
        {projects.map((p) => {
          const facts = p.keyFacts ?? [];
          return (
            <section key={p.slug} className="evc-project" aria-labelledby={`evc-${p.slug}`}>
              <header>
                <p className="mono m-0 text-muted">{p.number} · {p.period} · {p.status}</p>
                <h3 id={`evc-${p.slug}`} className="m-0"><Link href={`/projects/${p.slug}/`}>{p.title}</Link></h3>
                <p className="evc-role"><span className="mono">Role</span> {p.myRole}</p>
              </header>
              {facts.length > 0 ? (
                <table className="evc-table">
                  <caption className="sr-only">Figures quoted for {p.shortTitle}</caption>
                  <thead><tr><th scope="col">Figure</th><th scope="col">Value</th><th scope="col">Basis</th></tr></thead>
                  <tbody>
                    {facts.map((f) => (
                      <tr key={f.label}>
                        <th scope="row">{f.label}{f.note ? <small>{f.note}</small> : null}</th>
                        <td className="evc-val">{f.value}{f.unit ? <span> {f.unit}</span> : null}</td>
                        <td><span className="ev" data-ev={f.evidence}>{f.evidence}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="evc-none">No figures are published for this project: the team&apos;s geometry and results stay with the team until it approves them.</p>
              )}
              {(p.limitations?.length ?? 0) > 0 && (
                <div className="evc-lim"><span className="mono">Not shown</span><ul>{(p.limitations ?? []).slice(0, 2).map((l) => <li key={l}>{l}</li>)}</ul></div>
              )}
              {(p.documents?.length ?? 0) > 0 && (
                <p className="evc-docs"><span className="mono">Source</span> {(p.documents ?? []).map((d) => `${d.title}${d.note ? `. ${d.note}` : ''}`).join(' ')}</p>
              )}
            </section>
          );
        })}
      </div>
      <section className="evc-creds" aria-labelledby="evc-creds-h">
        <h3 id="evc-creds-h">Credentials</h3>
        <table className="evc-table">
          <thead><tr><th scope="col">Credential</th><th scope="col">Issued</th><th scope="col">Document</th></tr></thead>
          <tbody>
            {credentials.map((c) => (
              <tr key={c.id}>
                <th scope="row">{c.title}<small>{c.issuer}</small></th>
                <td>{c.issuedText || <span className="text-muted">Not stated</span>}</td>
                <td>{c.document ? <Link href={`/certificates/#${c.id}`}>{c.document.redacted ? 'Redacted PDF' : 'Original PDF'}</Link> : <span className="text-muted">Listed on the CV; document not on this site yet</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import CareerTimeline from '@/components/v2/CareerTimeline';
import { profile, site } from '@/lib/content';
import VisitKhutwa from '@/components/v2/VisitKhutwa';
import { withBase } from '@/lib/media';

export const metadata: Metadata = {
  title: 'About',
  description: 'Education, experience, skills and awards of Mustafa Alhallaq, mechanical engineering student at Al Hussein Technical University.',
  alternates: { canonical: '/about/' },
};

export default function About() {
  const { experience, education, awards, skills, exchange } = profile;
  return (
    <>
      <section className="border-b border-line">
        <div className="wrap grid gap-10 pb-14 pt-14 sm:pt-20 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h1 className="display text-[clamp(2.6rem,1.6rem+4vw,5rem)]">About</h1>
            <p className="lead mt-6 max-w-[52ch]">{site.intro}</p>
            <p className="mt-5 max-w-[60ch] text-ink-2">{site.statement}</p>
          </div>
          <aside className="lg:col-span-5 lg:pt-4" aria-label="At a glance">
            <dl className="m-0 border-t border-line-strong">
              {[
                ['Based in', site.location],
                ['Studying', 'B.Sc. Mechanical Engineering, HTU'],
                ['GPA', '3.70 / 4.00'],
                ['Graduating', 'June 2027 (expected)'],
                ['Interests', site.interests.join(', ')],
                ['Long term', 'Aerospace or Formula 1 engineering'],
              ].map(([k, v]) => (
                <div key={k} className="grid grid-cols-[7rem_1fr] gap-4 border-b border-line py-3"><dt className="figure-num pt-0.5">{k}</dt><dd className="m-0">{v}</dd></div>
              ))}
            </dl>
          </aside>
        </div>
      </section>

      <section aria-labelledby="tl-h" className="border-b border-line">
        <div className="wrap py-16">
          <h2 id="tl-h" className="h-section">Timeline</h2>
          <p className="mt-3 max-w-[62ch] text-muted">Education, projects, work and certificates by date. Bars show documented periods; diamonds mark dated certificates. Ongoing work is in red, expected milestones are dashed.</p>
          <div className="mt-6"><CareerTimeline /></div>
        </div>
      </section>

      <section aria-labelledby="edu" className="border-b border-line">
        <div className="wrap grid gap-10 py-16 lg:grid-cols-12">
          <h2 id="edu" className="h-section lg:col-span-4">Education</h2>
          <div className="lg:col-span-8">
            {education.map((e) => (
              <div key={e.institution} className="grid gap-2 border-t border-line py-6 sm:grid-cols-[12rem_1fr]">
                <p className="mono m-0 text-muted">{e.period}</p>
                <div>
                  <h3 className="h-sub m-0">{e.institution}</h3>
                  <p className="m-0 text-muted">{e.place}</p>
                  <p className="m-0 mt-3">{e.award}</p>
                  <p className="m-0 mt-1 text-ink-2">{e.detail}</p>
                </div>
              </div>
            ))}
            <p className="mt-4 max-w-[60ch] border-t border-line pt-6 text-ink-2">{exchange}</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="exp" className="border-b border-line">
        <div className="wrap grid gap-10 py-16 lg:grid-cols-12">
          <h2 id="exp" className="h-section lg:col-span-4">Experience</h2>
          <div className="lg:col-span-8">
            {experience.map((r) => (
              <div key={r.organisation} className="border-t border-line py-6">
                <p className="mono m-0 text-muted">{r.period}</p>
                <h3 className="h-sub m-0 mt-2">{r.organisation}</h3>
                <p className="m-0 text-ink-2">{r.title}</p>
                <ul className="prose mt-4">{r.points.map((pt) => <li key={pt}>{pt}</li>)}</ul>
                {r.note && <p className="text-sm text-muted">{r.note}</p>}
                {r.link && <Link href={r.link} className="link-arrow text-sm">{r.kind === 'team' ? 'Project page' : 'More about this role'}</Link>}
              </div>
            ))}
            <div className="border-t border-line py-6">
              <p className="mono m-0 text-muted">2026 to present</p>
              <h3 className="h-sub m-0 mt-2">Khutwa</h3>
              <p className="m-0 text-ink-2">Co-Founder &amp; Chief Financial Officer</p>
              <span className="mt-3 flex flex-wrap gap-x-6 gap-y-2"><Link href="/khutwa/" className="link-arrow inline-block text-sm">Entrepreneurship</Link><VisitKhutwa variant="inline" /></span>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="sk" className="border-b border-line bg-paper-2">
        <div className="wrap grid gap-10 py-16 lg:grid-cols-12">
          <h2 id="sk" className="h-section lg:col-span-4">Skills and languages</h2>
          <dl className="m-0 border-t border-line-strong lg:col-span-8">
            {skills.map((s) => (
              <div key={s.group} className="grid gap-2 border-b border-line py-4 sm:grid-cols-[12rem_1fr]"><dt className="font-[560]">{s.group}</dt><dd className="m-0 text-ink-2">{s.items.join(', ')}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="aw" className="border-b border-line">
        <div className="wrap grid gap-10 py-16 lg:grid-cols-12">
          <h2 id="aw" className="h-section lg:col-span-4">Awards and certificates</h2>
          <ul className="m-0 list-none border-t border-line p-0 lg:col-span-8">
            {awards.map((a) => (
              <li key={a.title} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line py-3.5"><span>{a.hasDocument ? <Link href={`/certificates/#${a.id}`}>{a.title}</Link> : a.title}{a.hasDocument && <span className="mono ml-2 text-[0.7rem] text-accent">PDF</span>}</span><span className="mono text-muted">{a.issuer}{a.year ? `, ${a.year}` : ''}</span></li>
            ))}
          </ul>
          <p className="lg:col-span-8 lg:col-start-5 m-0 text-sm"><Link href="/certificates/">Open the certificate archive</Link> <span className="text-muted">to view or download the documents: original certificates and redacted copies of the exchange letters.</span></p>
        </div>
      </section>

      <section id="contact" aria-labelledby="ct" className="scroll-mt-24">
        <div className="wrap grid gap-10 py-16 lg:grid-cols-12">
          <h2 id="ct" className="h-section lg:col-span-4">Contact</h2>
          <div className="lg:col-span-8">
            <a href={`mailto:${site.email}`} className="block [overflow-wrap:anywhere] text-[clamp(1.05rem,0.6rem+2vw,2.4rem)] [font-stretch:100%] sm:[font-stretch:108%] font-[540] no-underline hover:text-accent">{site.email}</a>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href={site.linkedin} rel="noopener noreferrer" target="_blank" className="btn btn-ghost">LinkedIn</a>
              <a href={withBase(site.cv)} download className="btn btn-ghost">Download CV</a>
            </div>
            <p className="mt-6 text-sm text-muted">Full project reports are available on request.</p>
          </div>
        </div>
      </section>
    </>
  );
}

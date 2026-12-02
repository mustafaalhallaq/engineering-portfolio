import type { Metadata } from 'next';
import Link from 'next/link';
import { getExperiencePages, profile } from '@/lib/content';
import VisitKhutwa from '@/components/v2/VisitKhutwa';

export const metadata: Metadata = {
  title: 'Experience',
  description: 'Professional, team and entrepreneurial experience of Mustafa Alhallaq.',
  alternates: { canonical: '/experience/' },
};

export default function Experience() {
  const pages = getExperiencePages();
  const href = (slug: string) => (slug === 'khutwa' ? '/khutwa/' : `/experience/${slug}/`);
  const rows = [
    ...profile.experience.map((r) => ({ key: r.organisation, period: r.period, org: r.organisation, title: r.title, summary: r.summary, link: r.link, kind: r.kind })),
    ...pages.filter((p) => !profile.experience.some((r) => r.organisation === p.organisation))
      .map((p) => ({ key: p.slug, period: p.period, org: p.organisation, title: p.title, summary: p.lead, link: href(p.slug), kind: p.kind })),
  ];
  const label = { professional: 'Professional', team: 'Team', venture: 'Venture' } as const;
  return (
    <>
      <section className="border-b border-line">
        <div className="wrap pb-12 pt-14 sm:pt-20">
          <h1 className="display text-[clamp(2.6rem,1.6rem+4vw,5rem)]">Experience</h1>
          <p className="lead mt-6 max-w-[54ch]">Alongside my degree: an apprenticeship in building services design, the robotic arm for the HTU Mars Rover Team, and a start-up.</p>
        </div>
      </section>
      <section aria-label="Roles">
        <ol className="wrap m-0 list-none pb-24 pt-4">
          {rows.map((r) => (
            <li key={r.key} className="border-b border-line">
              <Link href={r.link ?? '/about/#exp'} className="group grid gap-x-10 gap-y-2 py-8 no-underline md:grid-cols-12">
                <div className="md:col-span-3">
                  <p className="mono m-0 text-muted">{r.period}</p>
                  <p className="figure-num m-0 mt-1">{label[r.kind]}</p>
                </div>
                <div className="md:col-span-6">
                  <h2 className="m-0 text-[clamp(1.4rem,1.1rem+1vw,2rem)] font-[560] [font-stretch:108%] tracking-[-0.015em] group-hover:text-accent">{r.org}</h2>
                  <p className="m-0 mt-1 text-ink-2">{r.title}</p>
                </div>
                <p className="m-0 text-[0.95rem] text-ink-2 md:col-span-3">{r.summary}</p>
              </Link>
              {r.kind === 'venture' && <p className="m-0 pb-8 md:pl-[25%]"><VisitKhutwa variant="inline" /></p>}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

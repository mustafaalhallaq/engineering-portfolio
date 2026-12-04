import type { Metadata } from 'next';
import Link from 'next/link';
import homeJson from '@/content/home.json';
import { documented, getExperiencePages, getProjects, profile, site } from '@/lib/content';
import { media, withBase } from '@/lib/media';
import type { Fact } from '@/lib/types';
import HomeExperience, { type ChapterContent } from '@/components/v2/HomeExperience';
import HeroDrawing from '@/components/v2/HeroDrawing';
import VisitKhutwa from '@/components/v2/VisitKhutwa';
import KhutwaMap from '@/components/v2/KhutwaMap';
import StructuredData from '@/components/StructuredData';

export const metadata: Metadata = { alternates: { canonical: '/' } };

interface HomeChapter { id: string; num: string; kicker: string; project?: string; experience?: string; title: string; body: string; facts: string[]; cta: string; palette: string; sceneNote?: string }
const home = homeJson as { hero: { kicker: string; line: string; titleBlock: [string, string][] }; chapters: HomeChapter[] };

const BG: Record<string, [string, ChapterContent['tone']]> = {
  bone: ['#ebe7de', 'light'], night: ['#0b0e12', 'dark'], oxide: ['#a8442a', 'oxide'], graphite: ['#131417', 'dark'], blueprint: ['#0c1a2c', 'dark'],
};

export default function Home() {
  const projects = getProjects();
  const roles = getExperiencePages();
  const { experience, education, venture } = profile;

  const chapters: ChapterContent[] = [
    { id: 'intro', tone: 'dark', bg: BG.night[0] },
    ...home.chapters.map((c) => ({
      id: c.id, tone: BG[c.palette]?.[1] ?? 'light', bg: BG[c.palette]?.[0] ?? BG.bone[0],
      label: (c.project ? projects.find((x) => x.slug === c.project)?.shortTitle : roles.find((x) => x.slug === c.experience)?.organisation.split(' ')[0]) ?? c.title,
    })),
    { id: 'index', tone: 'light', bg: BG.bone[0] },
  ];
  const inChapters = new Set(home.chapters.map((c) => c.project).filter(Boolean));

  return (
    <HomeExperience chapters={chapters}>
      <StructuredData />
      {/* the first frame already wears the opening chapter's tone, before any script loads */}
      <script dangerouslySetInnerHTML={{ __html: `document.documentElement.dataset.homeTone='dark'` }} />
      {/* 00: the title sheet. The wing is drawn above; name and links sit on the lower edge. */}
      <section id="ch-intro" className="chapter hero" aria-labelledby="hero-name">
        <HeroDrawing />
        <div className="chapter-inner hero-inner">
          <p className="chapter-num hero-kicker">00 <span>{home.hero.kicker}</span></p>
          <div className="hero-low">
            <h1 id="hero-name" className="hero-name"><span>Mustafa</span> <span>Alhallaq</span></h1>
            <div className="hero-side">
              <p className="hero-line">{home.hero.line}</p>
              <ol className="hall-index" aria-label="The six exhibits">
                {home.chapters.map((c) => {
                  const p = c.project ? projects.find((x) => x.slug === c.project) : undefined;
                  const role = c.experience ? roles.find((x) => x.slug === c.experience) : undefined;
                  return (
                    <li key={c.id}><a href={`#ch-${c.id}`} data-hall={c.id}><span className="mono">{c.num}</span><span>{p?.shortTitle ?? role?.organisation.split(' ')[0] ?? c.title}</span></a></li>
                  );
                })}
              </ol>
              <div className="hero-links">
                <Link href="/projects/" className="btn">Projects</Link>
                <a href={withBase(site.cv)} download className="btn btn-ghost">Download CV</a>
                <a href={site.linkedin} className="btn btn-ghost" rel="me noopener" target="_blank">LinkedIn</a>
                <a href={`mailto:${site.email}`} className="btn btn-ghost">Email</a>
              </div>
              <dl className="title-block">
                {home.hero.titleBlock.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
            </div>
          </div>
        </div>
        <p className="scroll-cue" aria-hidden="true">Scroll to enter</p>
      </section>

      {home.chapters.map((c, ci) => {
        const p = c.project ? projects.find((x) => x.slug === c.project) : undefined;
        const role = c.experience ? roles.find((x) => x.slug === c.experience) : undefined;
        if (!p && !role) return null;
        const href = p ? `/projects/${p.slug}/` : `/experience/${role!.slug}/`;
        const facts: Fact[] = p ? c.facts.map((label) => p.keyFacts.find((k) => k.label === label)).filter(Boolean) as Fact[] : [];
        const fb = p?.cover ? media(p.cover.src) : null;
        return (
          <section key={c.id} id={`ch-${c.id}`} className="chapter" data-side={ci % 2 === 0 ? 'left' : 'right'} aria-labelledby={`h-${c.id}`}>
            <div className="chapter-inner">
              <div className="chapter-copy">
                <p className="chapter-num">{c.num} <span>{c.kicker}</span></p>
                <h2 id={`h-${c.id}`}>{c.title}</h2>
                <p className="body">{c.body}</p>
                {facts.length > 0 && (
                  <dl className="stat-row">
                    {facts.map((f) => (
                      <div key={f.label}><dt>{f.label}</dt><dd>{f.value}{f.unit ? <span className="text-[0.8em]"> {f.unit}</span> : null}<span className="ev" data-ev={f.evidence}>{f.evidence}</span></dd></div>
                    ))}
                  </dl>
                )}
                {c.sceneNote && <p className="scene-note mono"><span aria-hidden="true">◇</span> {c.sceneNote}</p>}
                {p?.status === 'in development' && <p className="mono mt-4 text-muted">Status: in development</p>}
                <Link href={href} className="enter" data-cursor-label="Open">{c.cta}</Link>
                {fb && p?.cover && <img className="chapter-fallback" src={fb.srcSet ? fb.src.replace('.webp', '-800.webp') : fb.src} alt={p.cover.alt} loading="lazy" width={fb.width} height={fb.height} />}
              </div>
            </div>
          </section>
        );
      })}

      {/* 07 and the index sheet: solid paper, ordinary reading layout */}
      <section id="ch-index" className="index-sheet border-t border-line" aria-labelledby="index-h">
        <div className="wrap grid gap-12 py-20 sm:py-28 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="chapter-num">07 <span>Entrepreneurship and technology</span></p>
            <h2 className="h-section mt-4">{venture.name}: {venture.title}</h2>
            <p className="mt-4 max-w-[46ch] text-ink-2">{venture.oneLine} {venture.competition}</p>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3"><Link href="/khutwa/" className="enter">Enter the Khutwa environment</Link><VisitKhutwa variant="inline" className="mt-8" /></div>
            <KhutwaMap compact />
          </div>
          <div className="lg:col-span-7">
            <h2 id="index-h" className="h-sub">Index of work</h2>
            <ol className="m-0 mt-4 list-none border-t border-line p-0">
              {projects.map((p) => (
                <li key={p.slug} className="border-b border-line">
                  <Link href={`/projects/${p.slug}/`} className="group grid grid-cols-[2.5rem_1fr_auto] items-baseline gap-4 py-4 no-underline">
                    <span className="mono text-muted">{p.number}</span>
                    <span className="text-[1.15rem] [font-stretch:106%] font-[550] group-hover:text-accent">{p.shortTitle}{!inChapters.has(p.slug) && <span className="mono ml-2 text-muted">new</span>}</span>
                    <span className="mono hidden text-muted sm:inline">{p.period}</span>
                  </Link>
                </li>
              ))}
              {roles.map((r) => (
                <li key={r.slug} className="border-b border-line">
                  <Link href={r.slug === 'khutwa' ? '/khutwa/' : `/experience/${r.slug}/`} className="group grid grid-cols-[2.5rem_1fr_auto] items-baseline gap-4 py-4 no-underline">
                    <span className="mono text-muted">{r.kind === 'venture' ? 'V' : 'E'}</span>
                    <span className="text-[1.15rem] [font-stretch:106%] font-[550] group-hover:text-accent">{r.organisation}</span>
                    <span className="mono hidden text-muted sm:inline">{r.period}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        </div>
        <div className="index-strip border-t border-line">
          <div className="wrap grid gap-10 py-16 md:grid-cols-3">
            <div>
              <h2 className="h-sub">Now</h2>
              <ul className="mt-3 space-y-2 text-ink-2">{experience.map((e) => <li key={e.organisation}>{e.title}, {e.organisation}<span className="mono block text-muted">{e.period}</span></li>)}</ul>
            </div>
            <div>
              <h2 className="h-sub">Education</h2>
              <ul className="mt-3 space-y-2 text-ink-2">{education.map((e) => <li key={e.institution}>{e.award}, {e.institution}<span className="mono block text-muted">{e.period} · {e.detail.split(',')[0]}</span></li>)}</ul>
              <p className="mt-4 text-ink-2"><Link href="/certificates/">Certificates</Link><span className="mono block text-muted">{documented.filter((c) => !c.document?.redacted).map((c) => c.title).join(', ')} (original PDFs){documented.some((c) => c.document?.redacted) ? `; ${documented.filter((c) => c.document?.redacted).map((c) => c.title).join(', ')} (redacted copies)` : ''}</span></p>
            </div>
            <div>
              <h2 className="h-sub">Contact</h2>
              <p className="mt-3 text-ink-2">I am looking for internships and graduate roles in aerodynamics, CFD, FEA and mechanical design.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a className="btn" href={`mailto:${site.email}`}>Email me</a>
                <a className="btn btn-ghost" href={withBase(site.cv)} download>CV</a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </HomeExperience>
  );
}

import type { Metadata } from 'next';
import fs from 'node:fs';
import path from 'node:path';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getProject, getProjects } from '@/lib/content';
import { media, withBase } from '@/lib/media';
import ProjectHero, { Meta } from '@/components/ProjectHero';
import Facts from '@/components/Facts';
import Environment from '@/components/v2/Environment';
import EnvTour, { tourStops } from '@/components/v2/EnvTour';
import { envFigures } from '@/lib/v2/content';
import SectionBlock from '@/components/SectionBlock';
import PrintButton from '@/components/PrintButton';
import SectionNav from '@/components/SectionNav';

export const dynamicParams = false;

export function generateStaticParams() {
  return getProjects().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = getProject(slug);
  if (!p) return {};
  // JPEG previews from scripts/og-images.mjs; projects without a cover use the site image.
  const og = path.join(process.cwd(), 'public', 'media', 'og', `${p.slug}.jpg`);
  const images = fs.existsSync(og) ? [{ url: `media/og/${p.slug}.jpg`, width: 1200, height: 630, alt: p.cover?.alt ?? p.title }] : undefined;
  return {
    title: p.shortTitle,
    description: p.summary,
    alternates: { canonical: `/projects/${p.slug}/` },
    openGraph: { title: p.title, description: p.summary, images },
  };
}

export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = getProject(slug);
  if (!p) notFound();
  const all = getProjects();
  // On an environment the drawing register already links the previous and next sheet, so those
  // two are left out of Related work rather than offered twice.
  const stops = tourStops().map((t) => t.path);
  const at = stops.indexOf(`/projects/${p.slug}/`);
  const adjacent = p.environment && at >= 0 ? [stops[(at - 1 + stops.length) % stops.length], stops[(at + 1) % stops.length]] : [];
  const related = ((p.related ?? []).map((s) => all.find((x) => x.slug === s)).filter(Boolean) as typeof all)
    .filter((r) => !adjacent.includes(`/projects/${r.slug}/`));
  const idx = all.findIndex((x) => x.slug === p.slug);
  const next = all[(idx + 1) % all.length];
  const prev = all[(idx - 1 + all.length) % all.length];

  return (
    <article>
      {p.environment ? (
        <>
          <Environment env={p.environment} title={p.shortTitle} subtitle={p.title !== p.shortTitle ? p.title : undefined} number={p.number} data={p.data} next="brief" {...envFigures(p.environment, p.cover?.alt)} />
          <header id="brief" className="brief scroll-mt-20">
            <div className="wrap grid gap-10 py-12 sm:py-16 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <div className="mono flex flex-wrap gap-x-4 text-muted"><span>Project {p.number}</span><span>{p.categories.join(' · ')}</span></div>
                <p className="lead mt-4 max-w-[52ch]">{p.summary}</p>
                <div className="mt-8"><Meta p={p} /></div>
              </div>
              <div className="lg:col-span-6">
                {p.cover && (() => { const m = media(p.cover.src); return (
                  <figure className="m-0">
                    <div className="frame border border-line bg-white p-2"><img src={m.src} srcSet={m.srcSet} sizes="(min-width: 1024px) 50vw, 100vw" width={m.width} height={m.height} alt={p.cover.alt} loading="lazy" className="block w-full" /></div>
                    <figcaption className="figure-num mt-2"><span className="ev mr-2" data-ev="measured">original</span>{p.cover.caption}{p.cover.source ? ` ${p.cover.source}.` : ''}</figcaption>
                  </figure>
                ); })()}
              </div>
            </div>
            {p.keyFacts.length > 0 && <div className="wrap pb-12"><Facts facts={p.keyFacts} /></div>}
          </header>
        </>
      ) : <ProjectHero p={p} />}

      {p.sections.length > 3 && (
        <SectionNav items={[
          ...p.sections.map((s, i) => ({ id: s.id, label: `${String(i + 1).padStart(2, '0')} ${s.heading}` })),
          ...(p.limitations || p.nextSteps ? [{ id: 'limitations', label: 'Limits' }] : []),
        ]} />
      )}

      {p.sections.map((s, i) => <SectionBlock key={s.id} s={s} index={i} project={p} />)}

      {(p.limitations || p.nextSteps) && (
        <section id="limitations" aria-labelledby="lim-h" className="scroll-mt-24 border-t border-line">
          <div className="wrap grid gap-x-12 gap-y-10 py-14 sm:py-20 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <div className="figure-num">{String(p.sections.length + 1).padStart(2, '0')}</div>
              <h2 id="lim-h" className="h-section mt-2">Limitations and next steps</h2>
            </div>
            <div className="grid gap-10 md:grid-cols-2 lg:col-span-8">
              {p.limitations && (
                <div>
                  <h3 className="h-sub">What this work does not show</h3>
                  <ul className="prose mt-4">{p.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
                </div>
              )}
              {p.nextSteps && (
                <div>
                  <h3 className="h-sub">What I would do next</h3>
                  <ul className="prose mt-4">{p.nextSteps.map((l) => <li key={l}>{l}</li>)}</ul>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      <section aria-label="Supporting documents and related work" className="border-t border-line bg-paper-2">
        <div className="wrap grid gap-10 py-14 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="h-sub">Supporting documents</h2>
            <ul className="mt-4 space-y-3 text-[0.95rem]">
              {(p.documents ?? []).map((d) => (
                <li key={d.title}>{d.href ? <a href={withBase(d.href)}>{d.title}</a> : <span>{d.title}</span>}<div className="muted text-sm">{d.note}{!d.href && <> <Link href="/about/#contact">Contact me</Link>.</>}</div></li>
              ))}
              {!p.documents?.length && <li className="muted">Not yet published.</li>}
            </ul>
            <div className="mt-6"><PrintButton /></div>
          </div>
          {related.length > 0 && <div className="lg:col-span-8">
            <h2 className="h-sub">Related work</h2>
            <ul className="mt-4 border-t border-line">
              {related.map((r) => (
                <li key={r.slug} className="border-b border-line">
                  <Link href={`/projects/${r.slug}/`} className="group flex items-baseline gap-4 py-4 no-underline">
                    <span className="mono text-muted">{r.number}</span>
                    <span className="text-lg [font-stretch:106%] font-[540] group-hover:text-accent">{r.shortTitle}</span>
                    <span className="ml-auto hidden text-sm text-muted sm:inline">{r.categories.slice(0, 2).join(' · ')}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>}
        </div>
      </section>

      {p.environment && <EnvTour current={`/projects/${p.slug}/`} />}
      {/* environments end with the drawing register, which already carries previous and next */}
      {all.length > 1 && !p.environment && (
        <nav aria-label="Previous and next project" className="no-print border-t border-line">
          <div className="wrap grid sm:grid-cols-2">
            {([['Previous', prev], ['Next', next]] as [string, typeof p][]).map(([label, proj], i) => {
              const t = proj.cover ? media(proj.cover.src) : null;
              return (
                <Link key={label} href={`/projects/${proj.slug}/`} rel={i ? 'next' : 'prev'}
                  className={`group flex items-center gap-5 py-8 no-underline ${i ? 'border-t border-line sm:justify-end sm:border-l sm:border-t-0 sm:pl-8 sm:text-right' : 'sm:pr-8'}`}>
                  {t && !i && <img src={t.srcSet ? t.src.replace('.webp', '-800.webp') : t.src} alt="" loading="lazy" className="hidden h-20 w-28 shrink-0 border border-line bg-white object-contain p-1 md:block" />}
                  <span>
                    <span className="figure-num block">{label} · {proj.number}</span>
                    <span className="mt-1 block text-[clamp(1.2rem,1rem+0.8vw,1.6rem)] leading-tight [font-stretch:108%] font-[560] tracking-[-0.012em] group-hover:text-accent">{proj.shortTitle}</span>
                  </span>
                  {t && i ? <img src={t.srcSet ? t.src.replace('.webp', '-800.webp') : t.src} alt="" loading="lazy" className="hidden h-20 w-28 shrink-0 border border-line bg-white object-contain p-1 md:block" /> : null}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </article>
  );
}

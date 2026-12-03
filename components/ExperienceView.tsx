import Link from 'next/link';
import type { ExperiencePage } from '@/lib/types';
import { md } from '@/lib/markdown';
import { media } from '@/lib/media';
import Gallery, { type GalleryItem } from './Gallery';
import Environment from './v2/Environment';
import KhutwaEnvironment from './v2/KhutwaEnvironment';
import { envFigures } from '@/lib/v2/content';

/** Renders a role page from content/experience/<slug>.json. Used for Epsilon, Khutwa and future roles. */
import EnvTour from './v2/EnvTour';

export default function ExperienceView({ e, eyebrow }: { e: ExperiencePage; eyebrow: string }) {
  const items: GalleryItem[] = (e.figures ?? []).map((f, i) => {
    const m = media(f.src);
    return { src: m.src, srcSet: m.srcSet, width: m.width, height: m.height, alt: f.alt, caption: f.caption, source: f.source, credit: f.credit, num: String(i + 1) };
  });
  const H = e.environment || e.slug === 'khutwa' ? 'p' : 'h1';
  return (
    <>
      {e.environment && <Environment env={e.environment} title={e.organisation} number={e.kind === 'venture' ? '07' : '06'} next="summary" {...envFigures(e.environment)} />}
      {!e.environment && e.slug === 'khutwa' && <KhutwaEnvironment />}
      <section id="summary" className="scroll-mt-20 border-b border-line">
        <div className="wrap grid gap-10 pb-14 pt-14 sm:pt-20 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="mono m-0 text-muted">{eyebrow} · {e.period}</p>
            <H className="display mt-4 text-[clamp(2.4rem,1.5rem+3.6vw,4.6rem)]">{e.organisation}</H>
            <p className="mt-4 text-[1.15rem] text-ink-2 [font-stretch:104%]">{e.title}</p>
            <p className="lead mt-6 max-w-[50ch]">{e.lead}</p>
          </div>
          <dl className="m-0 self-end border-t border-line-strong lg:col-span-5">
            {e.facts.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[7.5rem_1fr] gap-4 border-b border-line py-3"><dt className="figure-num pt-0.5">{k}</dt><dd className="m-0">{v}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      {e.process && (
        <section aria-labelledby="x-process" className="border-b border-line bg-paper-2">
          <div className="wrap py-14 sm:py-16">
            <h2 id="x-process" className="h-sub m-0">{e.process.heading}</h2>
            <ol className="m-0 mt-8 grid list-none gap-0 p-0 sm:grid-cols-2 lg:grid-cols-6">
              {e.process.steps.map((s, i) => (
                <li key={s.title} className="relative border-t border-line-strong pt-4 pr-5 pb-6">
                  <span aria-hidden="true" className="absolute -top-[5px] left-0 h-[9px] w-px bg-line-strong" />
                  <span className="figure-num">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="m-0 mt-1 text-[1.05rem] font-[580] [font-stretch:106%]">{s.title}</h3>
                  <p className="m-0 mt-1 text-[0.92rem] leading-snug text-ink-2">{s.text}</p>
                </li>
              ))}
            </ol>
            <p className="figure-num m-0 mt-2 max-w-[70ch]">{e.process.caption}</p>
          </div>
        </section>
      )}

      {e.sections.map((s, i) => (
        <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-24 border-b border-line">
          <div className="wrap grid gap-x-12 gap-y-4 py-14 sm:py-16 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <div className="figure-num">{String(i + 1).padStart(2, '0')}</div>
              <h2 id={`${s.id}-h`} className="h-section mt-2">{s.heading}</h2>
            </div>
            <div className="prose lg:col-span-8" dangerouslySetInnerHTML={{ __html: md(s.body) }} />
          </div>
        </section>
      ))}

      {items.length > 0 && (
        <section aria-label="Images" className="border-b border-line">
          <div className="wrap py-14"><Gallery items={items} layout={items.length === 1 ? 'wide' : items.length === 2 ? 'pair' : 'grid'} /></div>
        </section>
      )}

      {e.confidentiality && (
        <section aria-labelledby="x-conf" className="border-b border-line">
          <div className="wrap grid gap-x-12 gap-y-4 py-14 lg:grid-cols-12">
            <h2 id="x-conf" className="h-sub m-0 lg:col-span-4">{e.confidentiality.heading}</h2>
            <div className="lg:col-span-8">
              <p className="m-0 max-w-[60ch] text-ink-2">{e.confidentiality.body}</p>
              <ul className="m-0 mt-5 grid list-none gap-x-8 p-0 sm:grid-cols-2">
                {e.confidentiality.items.map((t) => (
                  <li key={t} className="flex items-baseline gap-3 border-b border-line py-2.5 text-[0.95rem]"><span aria-hidden="true" className="inline-block h-[7px] w-[7px] shrink-0 border border-dashed border-muted" />{t}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      <section aria-label="More">
        <div className={`wrap flex flex-wrap gap-x-8 gap-y-3 py-12 ${e.slug === 'epsilon' || e.slug === 'khutwa' ? 'pb-10' : 'pb-24'}`}>
          {(e.links ?? []).map((l) => /^https?:/.test(l.href)
            ? <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="link-arrow" aria-label={`${l.label} (opens in a new tab)`}>{l.label} ↗</a>
            : <Link key={l.href} href={l.href} className="link-arrow">{l.label}</Link>)}
          <Link href="/experience/" className="link-arrow">All experience</Link>
          <Link href="/projects/" className="link-arrow">Engineering projects</Link>
        </div>
      </section>
      {(e.slug === 'epsilon' || e.slug === 'khutwa') && <EnvTour current={e.slug === 'khutwa' ? '/khutwa/' : `/experience/${e.slug}/`} />}
    </>
  );
}

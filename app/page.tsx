import Link from 'next/link';
import { getProjects, profile, site } from '@/lib/content';
import { media, withBase } from '@/lib/media';

export default function Home() {
  const projects = getProjects();
  const flagship = projects.find((p) => p.layout === 'flagship') ?? projects[0];
  const rest = projects.filter((p) => p.slug !== flagship.slug && p.featured);
  const hero = media(site.hero.figure.src);
  const f = flagship.feature ?? {};
  const featFig = f.figure ?? flagship.cover;
  const pressure = featFig ? media(featFig.src) : null;
  const stats = f.stats ?? flagship.keyFacts.slice(0, 3).map((k) => [k.label, `${k.value}${k.unit ? ` ${k.unit}` : ''}`] as [string, string]);
  const { experience, education, awards, skills, venture, exchange } = profile;

  return (
    <>
      {/* Hero */}
      <section aria-labelledby="hero-name" className="relative overflow-hidden border-b border-line">
        <div className="wrap grid gap-10 pb-12 pt-12 sm:pt-16 lg:grid-cols-12 lg:gap-12 lg:pb-16 lg:pt-20">
          <div className="reveal lg:col-span-5 lg:pt-6">
            <p className="mono m-0 text-muted">Mechanical engineering · Al Hussein Technical University, Amman</p>
            <h1 id="hero-name" className="display mt-5 text-[clamp(3.1rem,1.6rem+6.2vw,6.6rem)]">
              Mustafa<br />Alhallaq
            </h1>
            <p className="lead mt-7 max-w-[34ch]">{site.hero.tagline}</p>
            <p className="mt-4 max-w-[46ch] text-ink-2">{site.intro}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={`/projects/${flagship.slug}/`} className="btn">{site.hero.cta}</Link>
              <a href={withBase(site.cv)} download className="btn btn-ghost">Download CV</a>
            </div>
          </div>
          <div className="lg:col-span-7">
            <figure className="m-0">
              <div className="frame border border-line bg-white p-2 sm:p-3">
                <img src={hero.src} srcSet={hero.srcSet} sizes="(min-width: 1024px) 58vw, 100vw" width={hero.width} height={hero.height}
                  alt={site.hero.figure.alt} fetchPriority="high" className="block w-full" />
              </div>
              <div className="dim-rule mt-5" aria-hidden="true" />
              <figcaption className="mt-3 flex flex-wrap justify-between gap-x-6 gap-y-1 text-sm">
                <span><span className="figure-num mr-2">Fig. 01</span><span className="text-ink-2">{site.hero.figure.caption}</span></span>
                {site.hero.figure.note && <span className="mono text-muted" dangerouslySetInnerHTML={{ __html: site.hero.figure.note }} />}
              </figcaption>
            </figure>
          </div>
        </div>
        {/* Credentials strip */}
        <div className="border-t border-line">
          <dl className="wrap m-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            {site.now.map(([k, v], i) => (
              <div key={k} className={`border-line py-5 sm:pr-6 ${i > 0 ? 'border-t sm:border-t-0' : ''} ${i % 2 === 1 ? 'sm:border-l sm:pl-6' : ''} ${i === 2 ? 'sm:border-t lg:border-t-0 lg:border-l lg:pl-6' : ''} ${i === 3 ? 'sm:border-t lg:border-t-0' : ''}`}>
                <dt className="figure-num">{k}</dt>
                <dd className="m-0 mt-1 text-[0.98rem]">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Flagship */}
      <section aria-labelledby="flag-h" className="band">
        <div className="wrap grid gap-12 py-16 sm:py-24 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="mono m-0 text-muted">Selected work · Project {flagship.number}{f.kicker ? ` · ${f.kicker}` : ''}</p>
            <h2 id="flag-h" className="h-section mt-4 text-[clamp(1.9rem,1.2rem+2.4vw,3.2rem)]">{flagship.shortTitle}</h2>
            <p className="mt-5 max-w-[48ch] text-[1.05rem] text-ink-2">{f.text ?? flagship.summary}</p>
            <dl className="mt-8 grid grid-cols-3 border-t border-line">
              {stats.map(([k, v]) => (
                <div key={k} className="border-b border-line py-4 pr-3">
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="m-0 mt-1 text-xl [font-stretch:108%] font-[540]">{v}</dd>
                </div>
              ))}
            </dl>
            {f.evidenceNote && <p className="ev mt-3" data-ev={f.evidence ?? 'simulated'}>{f.evidenceNote}</p>}
            <div className="mt-8"><Link href={`/projects/${flagship.slug}/`} className="link-arrow text-[1.05rem]">Open the case study</Link></div>
          </div>
          {pressure && featFig && (
          <div className="lg:col-span-7">
            <div className="frame bg-white p-2 sm:p-3">
              <img src={pressure.src} srcSet={pressure.srcSet} sizes="(min-width: 1024px) 58vw, 100vw" width={pressure.width} height={pressure.height} loading="lazy"
                alt={featFig.alt} className="block w-full" />
            </div>
            <p className="figure-num mt-2">Fig. 02 · {featFig.caption}{featFig.source ? ` ${featFig.source}.` : ''}</p>
          </div>
          )}
        </div>
      </section>

      {/* Other projects, as an index rather than a card grid */}
      <section aria-labelledby="work-h">
        <div className="wrap py-16 sm:py-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="work-h" className="h-section">More projects</h2>
            <Link href="/projects/" className="link-arrow">All work, with search and filters</Link>
          </div>
          <ol className="m-0 mt-10 list-none border-t border-line p-0">
            {rest.map((p) => {
              const t = p.cover ? media(p.cover.src) : null;
              return (
                <li key={p.slug} className="border-b border-line">
                  <Link href={`/projects/${p.slug}/`} className="group grid grid-cols-[2.5rem_1fr] items-start gap-x-4 gap-y-3 py-6 no-underline md:grid-cols-[3.5rem_1.2fr_1fr_160px] md:gap-x-8">
                    <span className="mono pt-1.5 text-muted">{p.number}</span>
                    <div>
                      <h3 className="m-0 text-[1.4rem] leading-tight [font-stretch:108%] font-[560] tracking-[-0.012em] group-hover:text-accent">{p.shortTitle}</h3>
                      <p className="mono m-0 mt-2 text-muted">{p.period} · {p.status}</p>
                    </div>
                    <p className="col-start-2 m-0 text-[0.97rem] text-ink-2 md:col-start-3">{p.summary}</p>
                    {t ? (
                      <img src={t.srcSet ? t.src.replace('.webp', '-800.webp') : t.src} alt="" loading="lazy" className="col-start-2 hidden aspect-[4/3] w-full border border-line bg-white object-contain p-1 md:col-start-4 md:row-start-1 md:block" />
                    ) : (
                      <span aria-hidden="true" className="hairline-grid hidden aspect-[4/3] w-full border border-line md:col-start-4 md:row-start-1 md:block" />
                    )}
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Research and computation */}
      <section aria-labelledby="comp-h" className="border-y border-line bg-paper-2">
        <div className="wrap grid gap-12 py-16 sm:py-24 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 id="comp-h" className="h-section">Research and computational work</h2>
            <p className="mt-5 max-w-[46ch] text-ink-2">
              I am most interested in problems where a fluid load and a structure have to be considered together. My working method is to build the simplest model that answers the question, check it against hand calculations where that is meaningful, and say plainly which numbers are validated and which are not.
            </p>
            <p className="mt-4 max-w-[46ch] text-ink-2">
              My exchange semester in Leoben added formal coursework in finite element methods, modelling and simulation, and computational engineering.
            </p>
          </div>
          <div className="lg:col-span-7">
            <dl className="m-0 border-t border-line-strong">
              {skills.filter((s) => s.group !== 'Languages').map((s) => (
                <div key={s.group} className="grid gap-2 border-b border-line py-4 sm:grid-cols-[12rem_1fr]">
                  <dt className="font-[560]">{s.group}</dt>
                  <dd className="m-0 text-ink-2">{s.items.join(', ')}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* Experience */}
      <section aria-labelledby="exp-h">
        <div className="wrap py-16 sm:py-24">
          <h2 id="exp-h" className="h-section">Experience</h2>
          <div className="mt-10 border-t border-line">
            {experience.map((r) => (
              <article key={r.organisation} className="grid gap-x-10 gap-y-3 border-b border-line py-8 lg:grid-cols-12">
                <div className="lg:col-span-4">
                  <p className="mono m-0 text-muted">{r.period}</p>
                  <h3 className="m-0 mt-2 text-[1.35rem] leading-tight [font-stretch:106%] font-[560]">{r.organisation}</h3>
                  <p className="m-0 mt-1 text-ink-2">{r.title}</p>
                </div>
                <div className="lg:col-span-8">
                  <p className="m-0 text-ink-2">{r.summary}</p>
                  <ul className="prose mt-4">{r.points.map((pt) => <li key={pt}>{pt}</li>)}</ul>
                  {r.note && <p className="mt-3 text-sm text-muted">{r.note}</p>}
                  {r.link && <Link href={r.link} className="link-arrow mt-2 inline-block text-sm">Project page</Link>}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Education and international */}
      <section aria-labelledby="edu-h" className="border-t border-line">
        <div className="wrap grid gap-12 py-16 sm:py-24 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 id="edu-h" className="h-section">Education</h2>
            <p className="mt-5 max-w-[40ch] text-ink-2">{exchange}</p>
          </div>
          <div className="grid gap-px self-start border border-line bg-line sm:grid-cols-2 lg:col-span-8">
            {education.map((e) => (
              <div key={e.institution} className="bg-paper p-6">
                <p className="mono m-0 text-muted">{e.period}</p>
                <h3 className="m-0 mt-3 text-[1.25rem] leading-tight [font-stretch:106%] font-[560]">{e.institution}</h3>
                <p className="m-0 mt-1 text-muted">{e.place}</p>
                <p className="m-0 mt-4">{e.award}</p>
                <p className="m-0 mt-1 text-ink-2">{e.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Entrepreneurship */}
      <section aria-labelledby="ven-h" className="border-t border-line bg-paper-2">
        <div className="wrap grid gap-8 py-14 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="mono m-0 text-muted">Alongside engineering</p>
            <h2 id="ven-h" className="h-section mt-3">{venture.name}: {venture.title}</h2>
            <p className="mt-4 max-w-[56ch] text-ink-2">{venture.oneLine} I lead its financial planning and budgeting, and we took part in the Queen Rania Center for Entrepreneurship competition.</p>
          </div>
          <div className="lg:col-span-5 lg:text-right"><Link href="/khutwa/" className="link-arrow">About Khutwa and my role</Link></div>
        </div>
      </section>

      {/* Awards */}
      <section aria-labelledby="aw-h" className="border-t border-line">
        <div className="wrap grid gap-10 py-16 sm:py-20 lg:grid-cols-12">
          <h2 id="aw-h" className="h-section lg:col-span-4">Awards and certificates</h2>
          <ul className="m-0 list-none border-t border-line p-0 lg:col-span-8">
            {awards.map((a) => (
              <li key={a.title} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line py-3.5">
                <span>{a.title}</span>
                <span className="mono text-muted">{a.issuer}{a.year ? `, ${a.year}` : ''}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" aria-labelledby="ct-h" className="band">
        <div className="wrap py-16 sm:py-24">
          <h2 id="ct-h" className="h-section">Contact</h2>
          <p className="mt-4 max-w-[52ch] text-ink-2">I am looking for internships, graduate roles and master's opportunities in aerospace, motorsport, simulation and mechanical design. Email is the quickest way to reach me.</p>
          <a href={`mailto:${site.email}`} className="mt-8 block [overflow-wrap:anywhere] text-[clamp(1.05rem,0.55rem+2.6vw,3rem)] leading-tight [font-stretch:100%] sm:[font-stretch:108%] font-[540] no-underline hover:text-accent">{site.email}</a>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={site.linkedin} rel="noopener noreferrer" target="_blank" className="btn btn-ghost !border-[var(--band-ink)]">LinkedIn</a>
            <a href={withBase(site.cv)} download className="btn btn-ghost !border-[var(--band-ink)]">Download CV (PDF)</a>
          </div>
        </div>
      </section>
    </>
  );
}

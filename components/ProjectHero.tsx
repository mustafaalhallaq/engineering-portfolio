import type { Project } from '@/lib/types';
import { media } from '@/lib/media';
import Facts from './Facts';

export function Meta({ p }: { p: Project }) {
  const rows: [string, React.ReactNode][] = [
    ['Period', p.period],
    ['Context', p.context],
    ['My role', p.myRole],
  ];
  if (p.team) rows.push(['Team', p.team.map((t) => t.name).join(', ')]);
  rows.push(['Tools', p.tools.join(', ')]);
  rows.push(['Status', p.status === 'completed' ? 'Completed' : p.status === 'in development' ? 'In development' : 'Planned']);
  return (
    <dl className="m-0 grid grid-cols-1 text-[0.95rem]">
      {rows.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[6.5rem_1fr] gap-4 border-b border-line py-2.5">
          <dt className="figure-num pt-0.5">{k}</dt><dd className="m-0 text-ink-2">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Image inside its white box, caption outside it so it keeps the page's text contrast. */
function Cover({ p, className = '', box = '' }: { p: Project; className?: string; box?: string }) {
  if (!p.cover) return null;
  const m = media(p.cover.src);
  return (
    <figure className={`m-0 ${className}`}>
      <div className={box}><img src={m.src} srcSet={m.srcSet} sizes="(min-width: 1100px) 1100px, 100vw" width={m.width} height={m.height} alt={p.cover.alt} fetchPriority="high" className="block w-full" /></div>
      <figcaption className="figure-num mt-2">{p.cover.caption}{p.cover.source ? ` ${p.cover.source}.` : ''}</figcaption>
    </figure>
  );
}

export default function ProjectHero({ p }: { p: Project }) {
  const title = (
    <>
      <div className="mono flex flex-wrap gap-x-4 text-muted"><span>Project {p.number}</span><span>{p.categories.join(' · ')}</span></div>
      <h1 className="display mt-4 text-[clamp(2.3rem,1.4rem+3.6vw,4.6rem)]">{p.title}</h1>
      <p className="lead mt-6 max-w-[58ch] text-ink-2">{p.summary}</p>
    </>
  );

  if (p.layout === 'flagship') {
    return (
      <header className="band">
        <div className="wrap pb-12 pt-14 sm:pt-20">
          <div className="reveal max-w-[62rem]">{title}</div>
          <Cover p={p} className="mt-12" box="frame bg-white p-2 sm:p-3" />
          <div className="mt-12 grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5"><Meta p={p} /></div>
            <div className="lg:col-span-7"><Facts facts={p.keyFacts} dark /></div>
          </div>
        </div>
      </header>
    );
  }
  if (p.layout === 'drawing') {
    return (
      <header className="hairline-grid border-b border-line">
        <div className="wrap pb-12 pt-14 sm:pt-20">
          <div className="reveal max-w-[60rem]">{title}</div>
          <div className="mt-10 border border-line-strong bg-paper">
            <div className="grid lg:grid-cols-12">
              <div className="border-b border-line-strong p-3 lg:col-span-8 lg:border-b-0 lg:border-r"><Cover p={p} box="bg-white" /></div>
              <div className="p-5 lg:col-span-4"><Meta p={p} /></div>
            </div>
          </div>
          <div className="mt-10"><Facts facts={p.keyFacts} /></div>
        </div>
      </header>
    );
  }
  if (p.layout === 'split') {
    return (
      <header className="border-b border-line bg-paper-2">
        <div className="wrap grid gap-10 pb-12 pt-14 sm:pt-20 lg:grid-cols-12">
          <div className="reveal lg:col-span-6">{title}<div className="mt-8"><Meta p={p} /></div></div>
          <div className="lg:col-span-6"><Cover p={p} box="frame border border-line bg-white p-3" /></div>
        </div>
        <div className="wrap pb-12"><Facts facts={p.keyFacts} /></div>
      </header>
    );
  }
  if (p.layout === 'programme') {
    return (
      <header className="border-b border-line">
        <div className="wrap grid gap-10 pb-12 pt-14 sm:pt-20 lg:grid-cols-12">
          <div className="reveal lg:col-span-7">{title}</div>
          <div className="lg:col-span-5 lg:pt-10"><Meta p={p} /></div>
        </div>
        {p.keyFacts.length > 0 && <div className="wrap pb-12"><Facts facts={p.keyFacts} /></div>}
      </header>
    );
  }
  // compact
  return (
    <header className="border-b border-line">
      <div className="wrap grid gap-10 pb-12 pt-14 sm:pt-20 lg:grid-cols-12">
        <div className="reveal lg:col-span-7">{title}<div className="mt-8"><Meta p={p} /></div></div>
        <div className="lg:col-span-5"><Cover p={p} box="border border-line bg-white p-3" /></div>
      </div>
      <div className="wrap pb-12"><Facts facts={p.keyFacts} /></div>
    </header>
  );
}
